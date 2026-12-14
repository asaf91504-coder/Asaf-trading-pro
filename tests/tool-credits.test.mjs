import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {runCreditTool} from '../server/tool-credits.mjs';
import {creditStatus} from '../server/credits.mjs';
import {toolFixture} from './tool-credit-fixture.mjs';
import {createScanMarketHandler} from '../netlify/functions/scan-market.mjs';
import {sharedScannerKey} from '../server/shared-scanner.mjs';
import {request} from './identity-fixture.mjs';
import {scanBars} from '../scanner-core.mjs';
const scanBody=(scanId,symbols=['AAPL'],extra={})=>({scanId,requestId:randomUUID(),symbols,filters:{minPrice:5},cachedOnly:true,...extra});
const ok=()=>Response.json({records:[{symbol:'AAPL'}]});
const balance=async f=>(await creditStatus(f.member.id,f)).remaining;
const call=(f,kind,body,execute=ok)=>runCreditTool({...f,kind,body},execute);
test('a paged scan costs two once; replay and subsequent pages do not debit again',async()=>{
 const f=await toolFixture(),id=randomUUID(),body=scanBody(id);let calls=0;
 const first=await call(f,'scanner',body,async()=>{calls++;return ok()});assert.equal((await first.json()).credits.charged,2);
 const replay=await call(f,'scanner',body,async()=>assert.fail('must replay'));
 assert.equal((await replay.json()).credits.charged,0);assert.equal(calls,1);
 assert.equal((await(await call(f,'scanner',scanBody(id,['MSFT']))).json()).credits.charged,0);
 assert.equal(await balance(f),48);
 await call(f,'scanner',scanBody(randomUUID()));assert.equal(await balance(f),46);
});
test('scan receipts bind customer, tool, filters, symbols and expiry',async()=>{
 const f=await toolFixture(),id=randomUUID();await call(f,'scanner',scanBody(id));
 for(const body of [scanBody(id),scanBody(id,['MSFT'],{filters:{minPrice:50}}),scanBody(id,['MSFT'],{cachedOnly:false})])assert.equal((await call(f,'scanner',body,async()=>assert.fail('conflicting operation'))).status,409);
 assert.equal((await call({...f,now:f.now+3600001},'scanner',scanBody(id,['MSFT']),async()=>assert.fail())).status,409);
 assert.equal(await balance(f),48);
});
test('one-credit balance blocks a scan before work, but allows a one-credit chart',async()=>{
 const f=await toolFixture({credits:1});
 assert.equal((await call(f,'scanner',scanBody(randomUUID()),async()=>assert.fail('no unpaid work'))).status,402);
 assert.equal(await balance(f),1);
 const chart={requestId:randomUUID(),symbol:'AAPL'};
 const first=await call(f,'chart',chart,async()=>Response.json({image:'pixels'}));assert.equal((await first.json()).credits.charged,1);assert.equal(await balance(f),0);
 assert.equal((await(await call(f,'chart',chart,async()=>assert.fail('replayed chart'))).json()).credits.charged,0);
});
test('known failures and unavailable scan data refund, while later page failure preserves the original charge',async()=>{
 const f=await toolFixture(),id=randomUUID();
 const failed=await call(f,'scanner',scanBody(id),async()=>Response.json({error:'failed'},{status:503}));assert.equal(failed.status,503);assert.equal(await balance(f),50);
 await call(f,'scanner',scanBody(id),async()=>Response.json({records:[],errors:[{symbol:'AAPL'}]}));assert.equal(await balance(f),50);
 await call(f,'scanner',scanBody(id));assert.equal(await balance(f),48);
 await call(f,'scanner',scanBody(id,['MSFT']),async()=>Response.json({error:'failed'},{status:503}));assert.equal(await balance(f),48);
});
test('owner remains unlimited and disabled credit deployments remain compatible',async()=>{
 const f=await toolFixture({credits:0}),env={...f.env,ASAF_CHAT_OWNER_MEMBER_ID:f.member.id,ASAF_ADMIN_MEMBER_IDS:f.member.id};
 for(const kind of ['scanner','chart'])assert.equal((await call({...f,env,run:async()=>assert.fail('owner credit storage')},kind,{},ok)).status,200);
 assert.equal((await call({...f,env:{...f.env,ASAF_WEEKLY_CREDITS_ENABLED:'false'}},'scanner',{})).status,200);
});
test('missing ids, reused ids across tools and overlapping concurrent scan pages cannot get free work',async()=>{
 const f=await toolFixture(),id=randomUUID(),body=scanBody(id);assert.equal((await call(f,'scanner',{})).status,400);
 let release;const held=call(f,'scanner',body,()=>new Promise(resolve=>{release=()=>resolve(ok())}));
 while(!release)await new Promise(resolve=>setImmediate(resolve));
 assert.equal((await call(f,'scanner',scanBody(id,['MSFT']),async()=>assert.fail('concurrent work'))).status,409);
 release();await held;assert.equal(await balance(f),48);
 assert.equal((await call(f,'chart',{requestId:body.requestId,symbol:'AAPL'},async()=>assert.fail('id collision'))).status,409);
});
test('scanner endpoint enforces the new price for an active trial and all its cached pages',async()=>{
 const f=await toolFixture(),env={...f.env,ASAF_HOURLY_SCANNER_ENABLED:'true',ASAF_MARKET_ENABLED:'true',ASAF_MARKET_DISPLAY_LICENSE_CONFIRMED:'true',ASAF_MARKET_PUBLIC_LICENSE_CONFIRMED:'true',ASAF_MARKET_DELAY_MINUTES:'0',ASAF_MARKET_ALLOWED_SYMBOLS:'AAPL,MSFT',TWELVE_DATA_API_KEY:'mock',ASAF_MARKET_REQUESTS_PER_MINUTE:'1'};
 const bars=Array.from({length:200},(_,i)=>({date:new Date(f.now-(201-i)*86400000).toISOString().slice(0,10),open:100+i,high:102+i,low:99+i,close:101+i,volume:10000}));
 f.db.set(sharedScannerKey(env)+':snapshot',JSON.stringify({records:['AAPL','MSFT'].map(symbol=>({...scanBars(symbol,bars),receivedAt:new Date(f.now).toISOString(),interval:'1day'})),errors:[],completedAt:new Date(f.now).toISOString(),nextUpdateAt:f.now+3600000}));
 const handler=createScanMarketHandler({env,run:f.run,now:()=>f.now,fetcher:async()=>assert.fail('no provider requests')});
 assert.equal((await handler(request('scan-market',{symbols:['AAPL']},f.user.cookie))).status,400);
 const id=randomUUID();
 for(const symbols of [['AAPL'],['MSFT']]){const response=await handler(request('scan-market',scanBody(id,symbols),f.user.cookie));assert.equal(response.status,200);assert.equal((await response.json()).records.length,1)}
 assert.equal(await balance(f),48);
});

test('the authenticated AI route quotes one credit for chart analysis and keeps ordinary chat at four',async()=>{
 const {default:handler}=await import('../netlify/functions/free-chat.mjs');
 const f=await toolFixture(),old=process.env,oldFetch=globalThis.fetch;
 process.env={...f.env,ASAF_AI_PROVIDER:'openai',ASAF_OPENAI_ENABLED:'true',OPENAI_API_KEY:'mock-only',PAYPAL_ENVIRONMENT:'sandbox',PAYPAL_CLIENT_ID:'mock',PAYPAL_CLIENT_SECRET:'mock',PAYPAL_WEBHOOK_ID:'mock',PAYPAL_PLAN_STARTER_ID:'P-STARTER',PAYPAL_PLAN_PLUS_ID:'P-PLUS',PAYPAL_PLAN_PRO_ID:'P-PRO',PAYPAL_PLAN_PREMIUM_ID:'P-PREMIUM'};
 globalThis.fetch=async(url,options)=>{assert.equal(url,'https://test.upstash.io');return Response.json({result:await f.run(JSON.parse(options.body))})};
 try{
  for(const [message,price] of [['נתח את הגרף והצג נקודת כניסה וסטופ־לוס',1],['Analyze the stock chart',1],['איך לקרוא דוח רבעוני?',4],['מה אתה חושב על השוק',4]]){
   const response=await handler(request('free-chat',{message,language:'he',symbol:'AAPL'},f.user.cookie));assert.equal(response.status,428);assert.equal((await response.json()).maxCredits,price);
  }
  assert.equal(await balance(f),50);
 }finally{process.env=old;globalThis.fetch=oldFetch}
});

test('annotated chart endpoint charges one, replays safely, and does not charge a plain chart or language redraw',async()=>{
 const {createPublicMarketHandler}=await import('../netlify/functions/public-market.mjs');
 const {marketSnapshotKey}=await import('../server/market-feed.mjs');
 const f=await toolFixture({credits:1}),env={...f.env,ASAF_HOURLY_SCANNER_ENABLED:'true',ASAF_MARKET_ENABLED:'true',ASAF_MARKET_DISPLAY_LICENSE_CONFIRMED:'true',ASAF_MARKET_PUBLIC_LICENSE_CONFIRMED:'true',ASAF_MARKET_DELAY_MINUTES:'0',ASAF_MARKET_ALLOWED_SYMBOLS:'AAPL',TWELVE_DATA_API_KEY:'mock',ASAF_MARKET_REQUESTS_PER_MINUTE:'10',PAYPAL_ENVIRONMENT:'sandbox',PAYPAL_CLIENT_ID:'mock',PAYPAL_CLIENT_SECRET:'mock',PAYPAL_WEBHOOK_ID:'mock',PAYPAL_PLAN_STARTER_ID:'P-STARTER',PAYPAL_PLAN_PLUS_ID:'P-PLUS',PAYPAL_PLAN_PRO_ID:'P-PRO',PAYPAL_PLAN_PREMIUM_ID:'P-PREMIUM'};
 const bars=Array.from({length:200},(_,i)=>({date:new Date(f.now-(201-i)*86400000).toISOString().slice(0,10),open:100+i,high:102+i,low:99+i,close:101+i,volume:10000}));
 const receivedAt=new Date(f.now).toISOString(),snapshot={symbol:'AAPL',bars,source:'Twelve Data',receivedAt,interval:'1day',latestBarTime:bars.at(-1).date};
 f.db.set(marketSnapshotKey('AAPL','1day',env),JSON.stringify(snapshot));
 f.db.set(sharedScannerKey(env)+':snapshot',JSON.stringify({records:[{...scanBars('AAPL',bars),receivedAt,interval:'1day'}],errors:[],completedAt:receivedAt,nextUpdateAt:f.now+3600000}));
 const handler=createPublicMarketHandler({env,run:f.run,now:()=>f.now,fetcher:async()=>assert.fail('no provider request')});
 const get=body=>handler(request('public-market',body,f.user.cookie));
 assert.equal((await get({symbol:'AAPL',cachedOnly:true})).status,200);assert.equal(await balance(f),1);
 const body={symbol:'AAPL',requestId:randomUUID(),scannerContext:{asOf:bars.at(-1).date,receivedAt}};
 const response=await get(body);assert.equal(response.status,200);const data=await response.json();assert.equal(data.credits.charged,1);assert.equal(await balance(f),0);assert.match(data.image,/^data:image\/png/);
 assert.equal((await(await get(body)).json()).credits.charged,0);assert.equal(await balance(f),0);
 assert.equal((await get({...body,requestId:randomUUID()})).status,402);
 assert.equal((await get({...body,scannerContext:{...body.scannerContext,autoAnnotate:false}})).status,400);
 assert.equal((await get({...body,requestId:undefined,analysisRequestId:data.analysisRequestId,language:'en',scannerContext:{...body.scannerContext,autoAnnotate:false},actions:data.researchActions})).status,200);assert.equal(await balance(f),0);
});
