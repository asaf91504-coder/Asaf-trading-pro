import test from 'node:test';
import assert from 'node:assert/strict';
import {clarityCopies,clarityCopy,setupApprovalNotice} from '../novice-clarity-copy.mjs';
import {chartLabelCopies,chartLabel,translatedChartMark} from '../chart-labels.mjs';
import {ventureChart} from '../server/venture-presentation.mjs';
import {createPublicMarketHandler} from '../netlify/functions/public-market.mjs';
import {marketSnapshotKey} from '../server/market-feed.mjs';
import {fixture,seed,env as authEnv,request} from './identity-fixture.mjs';
test('clarity copy covers ten languages and keeps public approval notices separate from the owner queue',()=>{
 assert.equal(Object.keys(clarityCopies).length,10);
 for(const [code,copy] of Object.entries(clarityCopies)){
  assert.deepEqual(Object.keys(copy),Object.keys(clarityCopies.he));
  assert.ok(clarityCopy('setupPending',code,{count:'17'}).includes('17'));
  for(const value of Object.values(copy)){assert.ok(value.trim());if(code!=='he')assert.doesNotMatch(value,/\p{Script=Hebrew}/u)}
 }
 const queue=[{status:'pending'},{status:'approved'},{status:'pending'}];
 assert.match(setupApprovalNotice({reviewer:true,queue,manualQueue:[{status:'pending'}]},'he'),/^3 /);
 assert.equal(setupApprovalNotice({reviewer:false,queue},'he'),clarityCopy('setupEmpty','he'));
 assert.equal(setupApprovalNotice({reviewer:true,queue:[]},'en'),clarityCopy('setupEmpty','en'));
});
test('chart captions translate semantic labels without changing annotation identity or numbers',()=>{
 for(const [code,copy] of Object.entries(chartLabelCopies)){
  assert.deepEqual(Object.keys(copy),Object.keys(chartLabelCopies.he));
  assert.equal(translatedChartMark('STOP 123.45',code),chartLabel(code,'stop')+' 123.45');
  assert.equal(translatedChartMark('INVERSE HEAD & SHOULDERS',code),chartLabel(code,'inverse'));
  if(code!=='he')for(const value of Object.values(copy))assert.doesNotMatch(value,/\p{Script=Hebrew}/u);
 }
 assert.equal(translatedChartMark('Unknown custom label','he'),'Unknown custom label');
});
const bars=Array.from({length:200},(_,i)=>({date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),open:100+i,high:103+i,low:99+i,close:102+i,volume:1000+i}));
const snapshot={symbol:'AAPL',bars,source:'Twelve Data',interval:'1day',latestBarTime:bars.at(-1).date,receivedAt:'2026-12-08T09:00:00Z',barPolicy:'previous-daily-sessions',latestBarMayBePartial:false};
test('Hebrew, Arabic and CJK captions change raster pixels while retaining the same research facts',async()=>{
 const reference=await ventureChart(snapshot,[{type:'levels',kind:'both'}],{language:'en'});
 for(const language of ['he','ar','zh','ja']){
  const result=await ventureChart(snapshot,[{type:'levels',kind:'both'}],{language});
  assert.equal(result.imageLanguage,language);assert.notEqual(result.image,reference.image);
  assert.deepEqual(result.accessibleLevels,reference.accessibleLevels);assert.deepEqual(result.readingSummary,reference.readingSummary);
  assert.equal(result.bars,undefined);assert.equal(result.volume,undefined);assert.equal(result.close,undefined);
  assert.equal(Buffer.from(result.image.split(',')[1],'base64').subarray(1,4).toString(),'PNG');
 }
});
test('changing raster language uses the same authenticated cached market snapshot without a provider request',async()=>{
 const state=fixture(),user=seed(state),env={...authEnv,ASAF_MARKET_ENABLED:'true',ASAF_MARKET_DISPLAY_LICENSE_CONFIRMED:'true',ASAF_MARKET_PUBLIC_LICENSE_CONFIRMED:'true',TWELVE_DATA_API_KEY:'fixture-only',ASAF_MARKET_DELAY_MINUTES:'0',ASAF_MARKET_ALLOWED_SYMBOLS:'AAPL'};
 const now=Date.parse(snapshot.receivedAt);state.db.set(marketSnapshotKey('AAPL','1day',env),JSON.stringify(snapshot));let calls=0;
 const handler=createPublicMarketHandler({env,run:state.run,now:()=>now,fetcher:async()=>{calls++;throw Error('Unexpected market provider request')}});
 const images=[];
 for(const language of ['he','en']){const response=await handler(request('public-market',{symbol:'AAPL',language,cachedOnly:true},user.cookie));assert.equal(response.status,200);images.push(await response.json())}
 assert.equal(calls,0);assert.notEqual(images[0].image,images[1].image);assert.equal(images[0].receivedAt,images[1].receivedAt);
});

test('the setups guide heading asks what a setup is',()=>{
 assert.equal(clarityCopy('setupGuideTitle','he'),'מה זה סטאפ?');
 assert.equal(clarityCopy('setupGuideTitle','en'),'What is a setup?');
 assert.match(clarityCopy('setupGuideBody','he'),/^סטאפ הוא/);
});
