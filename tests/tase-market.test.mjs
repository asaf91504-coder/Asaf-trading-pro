import test from 'node:test';
import assert from 'node:assert/strict';
import {createPublicMarketHandler} from '../netlify/functions/public-market.mjs';
import {readMarketSnapshot,marketSnapshotKey} from '../server/market-feed.mjs';
import {taseSnapshotKey,taseSelection,approvedTaseSymbols} from '../server/tase-market.mjs';
import {analysisMarket} from '../server/analysis-sources.mjs';
import {previousDailyBars} from '../market-quality.mjs';
import {fixture,seed,env as authEnv,request} from './identity-fixture.mjs';
const now=Date.now(),ownerId='12345678-1234-1234-1234-123456789abc';
const env={...authEnv,ASAF_TASE_ENABLED:'true',ASAF_TASE_DISPLAY_LICENSE_CONFIRMED:'true',TWELVE_DATA_API_KEY:'mock-israel-private',ASAF_CHAT_OWNER_MEMBER_ID:ownerId,ASAF_ADMIN_MEMBER_IDS:ownerId,ASAF_MARKET_AI_LICENSE_CONFIRMED:'true'};
const sample=(currency='ILA')=>({meta:{symbol:'TEVA',interval:'1day',currency,mic_code:'XTAE',exchange:'TASE',exchange_timezone:'Asia/Jerusalem'},values:Array.from({length:200},(_,i)=>({datetime:new Date(now-(201-i)*86400000).toISOString().slice(0,10),open:2400+i,high:2500+i,low:2300+i,close:2450+i,volume:10000+i}))});
function setup(settings={}){const state=fixture(),owner=seed(state),member=seed(state,'customer@example.test','22345678-1234-1234-1234-123456789abc','e'.repeat(64)),calls=[];const fetcher=async input=>{const url=new URL(input);calls.push(url);return url.hostname==='www.boi.org.il'?Response.json({exchangeRates:[{key:'USD',currentExchangeRate:4,unit:1,lastUpdate:new Date(now-86400000).toISOString()}]}):Response.json(sample());};const config={...env,...settings};return {state,owner,member,calls,fetcher,config,handler:createPublicMarketHandler({env:config,run:state.run,fetcher,now:()=>now})};}
test('TASE access is separate from US approval: disabled by default, owner-only after internal grant, customers need public grant',async()=>{
 const s=setup();for(const cookie of ['',s.member.cookie]){const get=await s.handler(request('public-market',null,cookie));assert.equal((await get.json()).tase.enabled,false);assert.equal((await s.handler(request('public-market',{symbol:'TASE:TEVA'},cookie))).status,503);}
 const available=await (await s.handler(request('public-market',null,s.owner.cookie))).json();assert.equal(available.enabled,true);assert.equal(available.tase.enabled,true);assert.deepEqual(available.intervals,['1day']);assert.equal(available.tase.aiAnalysisEnabled,false);assert.ok(available.symbols.includes('TASE:TEVA'));assert.ok(!available.symbols.includes('TEVA'));assert.ok(!available.symbols.includes('TASE:LUM.B402'));
 for(const key of ['ASAF_TASE_ENABLED','ASAF_TASE_DISPLAY_LICENSE_CONFIRMED']){const blocked=setup({[key]:'false'});assert.equal((await (await blocked.handler(request('public-market',null,blocked.owner.cookie))).json()).enabled,false);}
 assert.equal(s.calls.length,0);
 const publicData=setup({ASAF_TASE_PUBLIC_LICENSE_CONFIRMED:'true'});assert.equal((await (await publicData.handler(request('public-market',null,publicData.member.cookie))).json()).tase.enabled,true);assert.equal((await publicData.handler(request('public-market',{symbol:'TASE:TEVA'}))).status,401);
});
test('Israeli request is exchange/country-qualified, uses shared credits, normalizes server bars, emits PNG and no raw prices',async()=>{
 const s=setup(),r=await s.handler(request('public-market',{symbol:'TASE:TEVA',interval:'1day'},s.owner.cookie));const body=await r.json();assert.equal(r.status,200,JSON.stringify(body));assert.equal(body.symbol,'TASE:TEVA');assert.equal(body.currency,'ILS');assert.equal(body.priceUnit,'major');assert.equal(body.market,'IL');assert.equal(body.exchangeTimezone,'Asia/Jerusalem');assert.match(body.coverage,/סוף יום/);assert.match(body.image,/^data:image\/png;base64,/);
 for(const field of ['bars','close','open','high','low','volume','fx'])assert.equal(body[field],undefined,field);assert.doesNotMatch(JSON.stringify(body),/mock-israel-private|<svg/);
 const url=s.calls.find(u=>u.hostname==='api.twelvedata.com');assert.equal(url.searchParams.get('symbol'),'TEVA');assert.equal(url.searchParams.get('exchange'),'TASE');assert.equal(url.searchParams.get('country'),'Israel');assert.equal(url.searchParams.get('interval'),'1day');
 const stored=JSON.parse(s.state.db.get(taseSnapshotKey('TASE:TEVA',s.config)));assert.equal(stored.bars[0].close,24.5);assert.equal(stored.bars[0].volume,10000);assert.equal(stored.sourceCurrency,'ILA');assert.equal(stored.fx.rate,4);assert.equal(stored.volumeCoverage,'unconfirmed');
 const cached=await s.handler(request('public-market',{symbol:'TLV:TEVA'},s.owner.cookie));assert.equal(cached.status,200);assert.equal((await cached.json()).cached,true);assert.equal(s.calls.filter(u=>u.hostname==='api.twelvedata.com').length,1);
 assert.notEqual(taseSnapshotKey('TASE:TEVA',s.config),marketSnapshotKey('TEVA','1day',s.config));
 assert.ok([...s.state.db.keys()].some(k=>k.includes('market:provider-day:')));
});
test('a TASE symbol never fetches its US listing; bonds/intraday/unknown are rejected before a provider request',async()=>{
 const s=setup();for(const [symbol,interval] of [['TASE:TEVA','1min'],['TASE:LUM.B402','1day'],['TASE:ZZZZZZ','1day']]){const r=await s.handler(request('public-market',{symbol,interval},s.owner.cookie));assert.ok(r.status>=400);}
 assert.equal(s.calls.length,0);assert.ok(approvedTaseSymbols().length>800);assert.throws(()=>taseSelection('TEVA'));
});
test('foreign exchange identity, missing currency, wrong interval, partial/conflicting candles all fail closed',async()=>{
 for(const mutate of [data=>data.meta.mic_code='XNYS',data=>data.meta.exchange='NYSE',data=>data.meta.exchange_timezone='America/New_York',data=>data.meta.symbol='NICE',data=>data.meta.currency=null,data=>data.meta.currency='USD',data=>data.meta.interval='1min',data=>data.values[0].is_partial=true,data=>data.values.push({...data.values[0],close:2400})]){
  const s=setup(),data=sample();mutate(data);let calls=0;
  await assert.rejects(readMarketSnapshot({selected:'TASE:TEVA',memberId:ownerId,env:s.config,run:s.state.run,now,fetcher:async()=>{calls++;return Response.json(data);}}));assert.equal(calls,1);assert.equal(s.state.db.has(taseSnapshotKey('TASE:TEVA',s.config)),false);
 }
});
test('ILS data is not divided twice and an FX outage does not prevent a correctly labelled shekel chart',async()=>{
 const s=setup(),data=sample('ILS');for(const value of data.values)for(const key of ['open','high','low','close'])value[key]/=100;
 const snapshot=await readMarketSnapshot({selected:'TASE:TEVA',memberId:ownerId,env:s.config,run:s.state.run,now,fetcher:async input=>{if(new URL(input).hostname==='www.boi.org.il')throw Error('FX offline');return Response.json(data);}});assert.equal(snapshot.bars[0].close,24.5);assert.equal(snapshot.fx,null);assert.equal(snapshot.priceScale,1);
});
test('TASE excludes the current Jerusalem date, independently from the New York date',()=>{
 const candles=[{date:'2026-12-15'},{date:'2026-12-16'}],time=Date.parse('2026-12-15T23:30:00Z');assert.deepEqual(previousDailyBars(candles,time,'Asia/Jerusalem'),[candles[0]]);assert.deepEqual(previousDailyBars(candles,time),[]);
});
test('US AI approval cannot authorize Israeli candles, including a context-only follow-up',async()=>{
 let calls=0;await assert.rejects(analysisMarket({symbol:'TASE:TEVA'},{env,memberId:ownerId,run:async()=>{calls++;throw Error('unexpected')}}),/ניתוח AI/);assert.equal(calls,0);
});
