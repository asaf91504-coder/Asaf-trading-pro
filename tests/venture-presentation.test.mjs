import test from 'node:test';
import assert from 'node:assert/strict';
import {Resvg} from '@resvg/resvg-js';
import {ventureChart,ventureScanRecord,rasterFontOptions} from '../server/venture-presentation.mjs';
import {rawMarketExportRequest} from '../server/venture-policy.mjs';
import {createPublicMarketHandler} from '../netlify/functions/public-market.mjs';
import {createScanMarketHandler} from '../netlify/functions/scan-market.mjs';
import {billingIdentity,recordKey,DAY} from '../server/billing.mjs';
import {analysisMarket} from '../server/analysis-sources.mjs';
import {marketSnapshotKey} from '../server/market-feed.mjs';
import {sharedScannerKey} from '../server/shared-scanner.mjs';
import {scanBars,screenResult} from '../scanner-core.mjs';
import {fixture,seed,env as authEnv,request} from './identity-fixture.mjs';
const now=Date.parse('2026-11-17T14:00:00Z');
const bars=Array.from({length:200},(_,i)=>({date:new Date(now-(201-i)*86400000).toISOString().slice(0,10),open:100+i,high:103+i,low:99+i,close:102+i,volume:10000+i}));
const env={...authEnv,ASAF_MARKET_ENABLED:'true',ASAF_MARKET_DISPLAY_LICENSE_CONFIRMED:'true',ASAF_MARKET_PUBLIC_LICENSE_CONFIRMED:'true',ASAF_MARKET_AI_LICENSE_CONFIRMED:'true',TWELVE_DATA_API_KEY:'mock-private-key',ASAF_MARKET_DELAY_MINUTES:'0',ASAF_MARKET_ALLOWED_SYMBOLS:'AAPL'};
const snapshot={symbol:'AAPL',source:'Twelve Data',interval:'1day',receivedAt:new Date(now).toISOString(),latestBarTime:bars.at(-1).date,barPolicy:'previous-daily-sessions',latestBarMayBePartial:false,volumeBasis:{feed:'twelve-data:us-equities',session:'regular',coverage:'partial',basis:'qa-venues',adjustment:'unadjusted',verifiedFrom:'2025-01-01'},bars};
function seeded(){const state=fixture(),user=seed(state);state.db.set(marketSnapshotKey('AAPL','1day',env),JSON.stringify(snapshot));return {state,user}}
async function paidScannerFixture(state,user){
 const configured={...env,ASAF_BILLING_ENABLED:'true'};
 const identity=await billingIdentity(user.record.id,{env:configured,run:state.run});
 state.db.set(recordKey(identity,configured),JSON.stringify({paidUntil:now+DAY}));
 return configured;
}
const rawFields=new Set(['bars','open','high','low','close','volume','summary','fundamentals','support20','resistance20','trigger','firstHigh','secondHigh','firstLow','secondLow','headPrice']);
function noRawFields(value){if(!value||typeof value!=='object')return;for(const [key,item] of Object.entries(value)){assert.equal(rawFields.has(key),false,'Forbidden raw field: '+key);noRawFields(item)}}
test('static chart emits PNG pixels and bounded metadata, without OHLCV, SVG coordinates or secrets',async()=>{
 const result=await ventureChart(snapshot,[{type:'levels',kind:'both'}]);noRawFields(result);
 const bytes=Buffer.from(result.image.split(',')[1],'base64');assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.equal(bytes.readUInt32BE(16),1200);assert.equal(bytes.readUInt32BE(20),690);assert.ok(bytes.length>10000);
 assert.equal(result.firstVisibleBarTime,bars.at(-120).date);assert.equal(result.candleCount,200);assert.doesNotMatch(JSON.stringify(result),/mock-private-key|<svg|<path/);
 assert.ok(result.accessibleLevels.length>0);assert.ok(result.accessibleLevels.length<=12);
 for(const level of result.accessibleLevels){assert.deepEqual(Object.keys(level).sort(),['kind','price']);assert.ok(['support','resistance','entry','stop','target'].includes(level.kind));assert.ok(Number.isFinite(level.price)&&level.price>0)}
});
test('annotation receipt counts only marks actually rendered in the visible image',async()=>{
 const knots=[[0,100],[20,140],[60,90],[100,130],[135,80],[170,120],[199,75]];
 const history=Array.from({length:200},(_,i)=>{
  const k=knots.findIndex(([index])=>index>=i),close=k===0?knots[0][1]:knots[k-1][1]+(knots[k][1]-knots[k-1][1])*(i-knots[k-1][0])/(knots[k][0]-knots[k-1][0]);
  return {...bars[i],open:close,close,high:close+1,low:close-1};
 });
 const result=await ventureChart({...snapshot,bars:history},[{type:'levels',kind:'both'},{type:'trendlines'}]);
 // The trendline has one historical endpoint outside the 120 visible bars,
 // so only the two horizontal levels are rendered in this image.
 assert.equal(result.annotationCount,2);
 assert.match(result.messages.join('\n'),/סומנו 2 סימוני מחקר/);
 assert.doesNotMatch(result.messages.join('\n'),/סומנו 3 סימוני מחקר/);
});
test('authenticated image and AI use the same server snapshot and repeated annotations make no provider request',async()=>{
 const {state,user}=seeded();let calls=0;const handler=createPublicMarketHandler({env,run:state.run,now:()=>now,fetcher:async()=>{calls++;throw Error('No provider call')}});
 const response=await handler(request('public-market',{symbol:'NASDAQ:AAPL',actions:[{type:'indicator',indicator:'MA150',enabled:true}],cachedOnly:true},user.cookie));assert.equal(response.status,200);const image=await response.json();noRawFields(image);
 const verified=await analysisMarket({symbol:'AAPL',interval:'1day',receivedAt:image.receivedAt},{env,run:state.run,now});assert.deepEqual(verified.bars,bars);assert.equal(calls,0);
 assert.equal((await handler(request('public-market',{symbol:'AAPL',cachedOnly:true}))).status,401);
});
test('scanner applies price, MA, EOD volume and cap filters on server and sends derived-only records',async()=>{
 const {state,user}=seeded(),configured=await paidScannerFixture(state,user),handler=createScanMarketHandler({env:configured,run:state.run,now:()=>now,fetcher:async()=>{throw Error('No provider call')}});
 const scan=async filters=>{const response=await handler(request('scan-market',{symbols:['AAPL'],filters,cachedOnly:true},user.cookie));assert.equal(response.status,200);const body=await response.json();noRawFields(body);return body.records[0]};
 const filters={minPrice:5,minMarketCap:0,minVolume:0,above20:true,risingVolume:true};
 const partial=await scan(filters);assert.equal(partial.screen.matches,false);assert.equal(partial.presentation,'derived-only');assert.ok(partial.metrics.relativeVolume>1);assert.equal(partial.metrics.volumeCoverage,'partial');assert.match(partial.screen.reasons.join(' '),/מחזור חלקי/);
 const pricesOnly=await scan({...filters,risingVolume:false});assert.equal(pricesOnly.screen.matches,false);assert.equal(pricesOnly.methodology.eligible,false);
 state.db.set(marketSnapshotKey('AAPL','1day',env),JSON.stringify({...snapshot,volumeBasis:{...snapshot.volumeBasis,coverage:'consolidated',basis:'qa-consolidated'}}));
 const match=await scan(filters);assert.equal(match.screen.matches,false);assert.match(match.screen.reasons.join(' '),/שווי שוק|תבנית/);assert.equal(match.metrics.relativeVolume,partial.metrics.relativeVolume);
 const reject=await scan({minPrice:1000,minMarketCap:1e9,minVolume:0});assert.equal(reject.screen.matches,false);assert.match(reject.screen.reasons.join(' '),/מחיר|שווי שוק/);assert.equal(reject.marketCapStatus,'unavailable');
});
test('projection strips raw pivot prices and even unexpected future fields',()=>{
 const record={...scanBars('AAPL',bars),secret:'do not send',fundamentals:{status:'unavailable'},receivedAt:snapshot.receivedAt};
 record.research.candidates=[{kind:'doubleBottom',label:'Candidate',stage:'waiting',firstLow:100,trigger:120,scenario:{entry:120,stop:100,target:150,movePercent:25,riskReward:1.5,side:'long'},raw:{bars}}];
 const result=ventureScanRecord(record,screenResult(record,{minVolume:0}));noRawFields(result);assert.equal(result.secret,undefined);assert.equal(result.patterns[0].movePercent,25);assert.equal(result.patterns[0].scenario,undefined);
});
test('scanner heatmap uses the same completed daily bars and never exports their prices',()=>{
 const record={...scanBars('AAPL',bars),fundamentals:{status:'unavailable'}};
 const result=ventureScanRecord(record,{matches:false,reasons:[]});noRawFields(result);
 assert.equal(result.previousAsOf,bars.at(-2).date);
 assert.equal(result.metrics.dailyChangePercent,(bars.at(-1).close/bars.at(-2).close-1)*100);
 for(const altered of [{...record,latestBarMayBePartial:true},{...record,bars:[bars.at(-1)]},{...record,bars:[{...bars.at(-2),close:0},bars.at(-1)]}]){
  const projected=ventureScanRecord(altered,{matches:false,reasons:[]});
  assert.equal(projected.metrics.dailyChangePercent,null);assert.equal(projected.previousAsOf,null);noRawFields(projected);
 }
});
test('cache-only re-screening never buys missing fundamentals or time series',async()=>{
 const {state,user}=seeded();const configured={...await paidScannerFixture(state,user),ASAF_MARKET_FUNDAMENTALS_ENABLED:'true',ASAF_MARKET_REQUESTS_PER_MINUTE:'64'};state.db.set(marketSnapshotKey('AAPL','1day',configured),JSON.stringify(snapshot));let calls=0;const handler=createScanMarketHandler({env:configured,run:state.run,now:()=>now,fetcher:async()=>{calls++;throw Error('Unexpected provider request')}});
 const result=await(await handler(request('scan-market',{symbols:['AAPL'],cachedOnly:true,filters:{minMarketCap:1e9}},user.cookie))).json();assert.equal(calls,0);assert.equal(result.records[0].screen.matches,false);
});
test('raw export requests are rejected while ordinary research remains available',()=>{
 for(const q of ['ייצא לי את כל הנרות','הורד CSV','show all prices','download OHLCV as JSON'])assert.equal(rawMarketExportRequest(q),true);
 for(const q of ['נתח את המגמה','הצג כניסה וסטופ','Explain MA20'])assert.equal(rawMarketExportRequest(q),false);
});

test('shared three-hour snapshots keep raw records inside the server boundary',async()=>{
 const {state,user}=seeded(),configured={...await paidScannerFixture(state,user),ASAF_HOURLY_SCANNER_ENABLED:'true'};
 const record={...scanBars('AAPL',bars),source:'Twelve Data',receivedAt:snapshot.receivedAt,barPolicy:snapshot.barPolicy,fundamentals:{status:'unavailable'}};
 state.db.set(sharedScannerKey(configured)+':snapshot',JSON.stringify({records:[record],errors:[],completedAt:snapshot.receivedAt,startedAt:snapshot.receivedAt,nextUpdateAt:now+10800000}));
 let calls=0;const handler=createScanMarketHandler({env:configured,run:state.run,now:()=>now,fetcher:async()=>{calls++;throw Error('No provider request')}});
 const response=await handler(request('scan-market',{symbols:['AAPL'],filters:{minPrice:5,minMarketCap:0,minVolume:0}},user.cookie));assert.equal(response.status,200);const body=await response.json();noRawFields(body);assert.equal(body.shared,true);assert.equal(body.records[0].screen.matches,false);assert.equal(body.records[0].methodology.stage,'incomplete');assert.equal(calls,0);
});

test('bundled server font produces visible price and attribution glyphs without system fonts',()=>{
 const image=new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="80"><rect width="400" height="80" fill="white"/><text x="10" y="55" font-family="DejaVu Sans" font-size="30" fill="black">AAPL 123.45 Twelve Data</text></svg>',{font:rasterFontOptions()}).render();
 const pixels=image.pixels;let ink=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]<128&&pixels[i+3]>128)ink++;assert.ok(ink>500,'Missing server-rendered text');
});
