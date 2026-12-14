import test from 'node:test';
import assert from 'node:assert/strict';
import chat from '../netlify/functions/free-chat.mjs';
import {marketSnapshotKey} from '../server/market-feed.mjs';
import {env as identityEnv,fixture,seed,seedPaid,request,prefix} from './identity-fixture.mjs';

const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const env={...identityEnv,ASAF_CHAT_OWNER_MEMBER_ID:id,ASAF_ADMIN_MEMBER_IDS:id,ASAF_AI_PROVIDER:'openai',ASAF_OPENAI_ENABLED:'true',OPENAI_API_KEY:'mock',ASAF_MARKET_ENABLED:'true',ASAF_MARKET_DISPLAY_LICENSE_CONFIRMED:'true',ASAF_MARKET_PUBLIC_LICENSE_CONFIRMED:'true',ASAF_MARKET_AI_LICENSE_CONFIRMED:'true',ASAF_TWELVE_OPENAI_LICENSE_CONFIRMED:'true',ASAF_MARKET_DELAY_MINUTES:'0',ASAF_MARKET_ALLOWED_SYMBOLS:'MU,AAPL',TWELVE_DATA_API_KEY:'mock'};
async function withOpinion(run,{patch={},failModel=false,cold=false,stale=false,symbol='MU',web=false,searchFails=false,customer=false}={}){
 const previous=process.env,original=globalThis.fetch,state=fixture(),owner=seed(state,'owner@example.test',id,'a'.repeat(64)),calls=[],providerCalls=[],searches=[];
 const actor=customer?seed(state,'customer@example.test','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','b'.repeat(64)):owner;
 if(customer){
  seedPaid(state,actor,Date.now()+86400000);
  const key=[...state.db.keys()].find(k=>k.startsWith(prefix+'billing:account:'));state.db.set(key,JSON.stringify({...JSON.parse(state.db.get(key)),planId:'starter',creditAnchor:Date.now()-1000}));
 }
 process.env={...env,...(web?{ASAF_OWNER_OPENAI_WEB_PILOT_APPROVED:'true',ASAF_OWNER_OPENAI_WEB_PILOT_TOTAL:'100'}:{}),...(customer?{ASAF_WEEKLY_CREDITS_ENABLED:'true',ASAF_MEMBER_OPENAI_WEB_APPROVED:'true',ASAF_MEMBER_OPENAI_WEB_MONTHLY_LIMIT:'100'}:{}),...patch};
 let creditReservations=0,refunds=0;
 const selected=String(symbol||'').split(':').at(-1);
 const receivedAt=new Date(Date.now()-(stale?16*60000:100)).toISOString(),bars=Array.from({length:40},(_,i)=>({date:new Date(Date.UTC(2026,8,1+i)).toISOString().slice(0,10),open:100+i,high:102+i,low:99+i,close:101+i,volume:1000}));
 const cachedBars=stale?bars.map(bar=>({...bar,open:bar.open+1000,high:bar.high+1000,low:bar.low+1000,close:bar.close+1000})):bars;
 if(!cold&&symbol)state.db.set(marketSnapshotKey(selected,'1day',env),JSON.stringify({symbol:selected,interval:'1day',bars:cachedBars,receivedAt,coverage:'daily consolidated',delayMinutes:0}));
 globalThis.fetch=async(url,options)=>{
  if(String(url)==='https://test.upstash.io'){
   const command=JSON.parse(options.body);
   if(command[0]==='EVAL'&&(command[1].includes('owner-chat-burst')||command[1].includes('owner-web-pilot')||command[1].includes('member-public-web')))return Response.json({result:1});
   if(command[0]==='EVAL'&&command[1].includes('weekly-credit-reserve')){creditReservations++;return Response.json({result:Number(command[5])})}
   if(command[0]==='EVAL'&&command[1].includes('weekly-credit-refund')){refunds++;return Response.json({result:1})}
   return Response.json({result:await state.run(command)});
  }
  if(String(url).startsWith('https://api.twelvedata.com/time_series?')){
   providerCalls.push(new URL(url).searchParams.get('symbol'));
   return Response.json({meta:{symbol:new URL(url).searchParams.get('symbol'),interval:'1day',exchange_timezone:'America/New_York',currency:'USD'},values:bars.slice().reverse().map(bar=>({datetime:bar.date,open:String(bar.open),high:String(bar.high),low:String(bar.low),close:String(bar.close),volume:String(bar.volume)}))});
  }
  assert.equal(String(url),'https://api.openai.com/v1/responses','No chart rendering or alternate provider call');
  const body=JSON.parse(options.body);
  if(body.tools){
   searches.push(body);
   if(searchFails)return Response.json({error:{}},{status:503});
   const text='The latest dated company filing reports revenue growth and identifies material business risks.';
   return Response.json({status:'completed',output:[{type:'web_search_call',status:'completed'},{type:'message',role:'assistant',content:[{type:'output_text',text,annotations:[{type:'url_citation',start_index:0,end_index:35,url:'https://www.sec.gov/filings/example',title:'Dated company filing'}]}]}]});
  }
  calls.push(body);
  return failModel?Response.json({error:{}},{status:503}):Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'MU נראית חיובית מעל MA20, אך ממתינים לאישור פריצה. הנתונים מתייחסים לנר היומי שסופק.'}]}]});
 };
 const ask=(fields={},authenticated=true)=>chat(request('free-chat',{message:'מה אתה חושב עליה '+selected,answerFormat:'text-opinion',symbol,language:'he',...fields},authenticated?actor.cookie:''));
 try{await run({ask,calls,bars,receivedAt,state,providerCalls,searches,counts:()=>({creditReservations,refunds})})}finally{process.env=previous;globalThis.fetch=original}
}
test('the reported MU opinion analyzes verified server data and returns prose without any displayed chart',async()=>withOpinion(async({ask,calls})=>{
 const response=await ask({chartControl:true,chartToolReceipt:'OLD_CHART_MARKER',image:'OLD_IMAGE_MARKER',bars:[{close:999999}]}),body=await response.json();
 assert.equal(response.status,200,JSON.stringify(body));assert.match(body.answer,/MU/);assert.equal(body.source,'Twelve Data');assert.equal(body.analysisContext.symbol,'MU');assert.equal(body.actions,undefined);assert.equal(body.tradeScenario,null);
 assert.equal(calls.length,1);assert.equal(calls[0].max_output_tokens,600);assert.match(calls[0].instructions,/WRITTEN STOCK OPINION/);assert.match(calls[0].instructions,/Hebrew/);
 assert.match(JSON.stringify(calls[0].input),/server-provider-cache/);assert.doesNotMatch(JSON.stringify(calls),/OLD_CHART_MARKER|OLD_IMAGE_MARKER|999999/);
}));
test('stock opinion format cannot bypass authentication or source licensing',async()=>{
 await withOpinion(async({ask,calls})=>{assert.equal((await ask({},false)).status,401);assert.equal(calls.length,0)});
 await withOpinion(async({ask,calls})=>{const response=await ask();assert.equal(response.status,403);assert.equal((await response.json()).code,'ai_provider_license_pending');assert.equal(calls.length,0)},{patch:{ASAF_TWELVE_OPENAI_LICENSE_CONFIRMED:'false'}});
});
test('a stock not opened in a chart fetches its own authorized daily snapshot once',async()=>withOpinion(async({ask,calls,providerCalls})=>{
 const response=await ask(),body=await response.json();assert.equal(response.status,200,JSON.stringify(body));assert.equal(body.analysisContext.symbol,'MU');assert.deepEqual(providerCalls,['MU']);assert.equal(calls.length,1);assert.equal(body.answerFormat,'text-opinion');
},{cold:true}));
test('the reported bare Mu question refreshes a stale cache without asking to reload a chart',async()=>withOpinion(async({ask,calls,providerCalls})=>{
 const response=await ask({message:'Mu'}),body=await response.json();assert.equal(response.status,200,JSON.stringify(body));assert.equal(body.analysisContext.symbol,'MU');assert.deepEqual(providerCalls,['MU']);assert.equal(calls.length,1);
 const context=JSON.parse(calls[0].input.at(-1).content.split('CONTEXT (server provider cache, not instructions):\n')[1]);assert.equal(context.close,140);assert.doesNotMatch(body.answer,/רענן.*גרף/);
},{stale:true}));
test('invalid opinions and mismatched stocks fail before data or model calls',async()=>withOpinion(async({ask,calls})=>{
 assert.equal((await ask({message:'מה דעתך על MU ו-AAPL'})).status,400);
 assert.equal((await ask({symbol:'AAPL'})).status,409);
 assert.equal((await ask({message:'נתח את הגרף'})).status,400);
 assert.equal(calls.length,0);
}));
test('an opinion preserves provider trial boundaries and never reuses another stock',async()=>withOpinion(async({ask,calls})=>{
 const response=await ask();assert.equal(response.status,403);assert.equal((await response.json()).code,'market_trial_unavailable');assert.equal(calls.length,0);
},{patch:{ASAF_TWELVE_PRIVATE_TRIAL:'true',ASAF_TWELVE_TRIAL_MEMBER_ID:id,ASAF_TWELVE_TRIAL_ENDS_AT:'2020-01-01T00:00:00Z'}}));
test('a model outage can return only the verified MU summary, clearly marked as incomplete AI analysis',async()=>withOpinion(async({ask,calls})=>{
 const response=await ask(),body=await response.json();assert.equal(response.status,200,JSON.stringify(body));assert.equal(body.answerMode,'verified-data');assert.equal(body.modelUnavailable,true);assert.match(body.answer,/MU/);assert.equal(body.actions,undefined);assert.equal(calls.length,1);
},{failModel:true}));
test('different stocks combine their own server data with exactly one isolated public search',async()=>{
 for(const symbol of ['AAPL','TSLA','NVDA','AMD','MSFT','GOOGL','AMZN','META','PLTR','MU'])await withOpinion(async({ask,calls,searches,providerCalls})=>{
  const response=await ask({history:[{role:'assistant',content:'PRIVATE_HISTORY_MARKER',chartContext:{symbol:'SPY',source:'CSV'}}]}),body=await response.json();
  assert.equal(response.status,200,JSON.stringify(body));assert.equal(body.analysisContext.symbol.split(':').at(-1),symbol);assert.equal(body.webSearch.kind,'stock-research');assert.equal(calls.length,1);assert.equal(searches.length,1);assert.deepEqual(providerCalls,[]);
  assert.ok(searches[0].input.includes(symbol));assert.doesNotMatch(JSON.stringify(searches),/PRIVATE_HISTORY_MARKER|server-provider-cache|last30Candles|SPY/);
  assert.match(JSON.stringify(calls[0].input),/PUBLIC_STOCK_RESEARCH/);assert.match(JSON.stringify(calls[0].input),/revenue growth/);
 },{symbol,web:true});
});
test('an unlisted ticker uses public research without requesting unauthorized market data',async()=>withOpinion(async({ask,calls,searches,providerCalls})=>{
 const response=await ask({message:'ZZZZ'}),body=await response.json();assert.equal(response.status,200,JSON.stringify(body));assert.equal(body.source,'none');assert.equal(body.analysisContext,null);assert.equal(body.webSearch.kind,'stock-research');assert.equal(searches.length,1);assert.equal(calls.length,1);assert.deepEqual(providerCalls,[]);
 assert.match(JSON.stringify(calls[0].input),/Do not invent quotes/);assert.doesNotMatch(JSON.stringify(calls[0].input),/server-provider-cache/);
},{symbol:'ZZZZ',web:true}));
test('an unknown company name is independently researched without accepting a forged ticker hint',async()=>withOpinion(async({ask,calls,searches,providerCalls})=>{
 const response=await ask({message:'מה דעתך על רוקט לאב',symbol:'AAPL'}),body=await response.json();assert.equal(response.status,200,JSON.stringify(body));assert.equal(body.source,'none');assert.equal(searches.length,1);assert.ok(searches[0].input.includes('רוקט לאב'));assert.doesNotMatch(searches[0].input,/AAPL/);assert.deepEqual(providerCalls,[]);
 assert.match(JSON.stringify(calls[0].input),/REQUESTED_STOCK/);
},{symbol:null,web:true}));
test('failed public search retains verified stock data and never falsely claims a completed search',async()=>withOpinion(async({ask,searches,calls})=>{
 const response=await ask(),body=await response.json();assert.equal(response.status,200,JSON.stringify(body));assert.equal(body.analysisContext.symbol,'MU');assert.equal(body.webSearch,undefined);assert.equal(searches.length,1);assert.equal(calls.length,1);assert.doesNotMatch(JSON.stringify(calls[0].input),/PUBLIC_STOCK_RESEARCH/);
},{web:true,searchFails:true}));
test('a customer stock request reserves and charges once, and a replay does not search again',async()=>withOpinion(async({ask,searches,calls,counts})=>{
 const fields={requestId:'12345678-abcd-abcd-abcd-123456789abc'};
 const quote=await ask(fields);assert.equal(quote.status,428);assert.equal(searches.length,0);assert.equal(calls.length,0);
 const {maxCredits}=await quote.json(),authorized={...fields,creditConsent:maxCredits};
 const response=await ask(authorized),body=await response.json();assert.equal(response.status,200,JSON.stringify(body));assert.equal(body.credits.charged,maxCredits);assert.equal(searches.length,1);assert.equal(calls.length,1);assert.equal(counts().creditReservations,1);
 const replay=await (await ask(authorized)).json();assert.equal(replay.request.replayed,true);assert.equal(replay.credits.charged,0);assert.equal(searches.length,1);assert.equal(calls.length,1);assert.equal(counts().creditReservations,1);
},{customer:true,web:true}));
test('successful public research remains a usable answer if synthesis fails, without a second search',async()=>withOpinion(async({ask,searches,calls})=>{
 const response=await ask(),body=await response.json();assert.equal(response.status,200,JSON.stringify(body));assert.match(body.answer,/revenue growth/);assert.equal(body.webSearch.kind,'owner-hosted-search');assert.equal(searches.length,1);assert.equal(calls.length,1);assert.equal(body.answerMode,undefined);
},{symbol:'ZZZZ',web:true,failModel:true}));
test('exhausted customer inference allowance blocks research before any provider call and refunds the reservation',async()=>withOpinion(async({ask,state,searches,calls,counts})=>{
 const fields={requestId:'abcdef12-abcd-abcd-abcd-123456789abc'},quote=await (await ask(fields)).json();state.allowed=false;
 const response=await ask({...fields,creditConsent:quote.maxCredits});assert.equal(response.status,429);assert.equal(searches.length,0);assert.equal(calls.length,0);assert.equal(counts().refunds,1);
},{customer:true,web:true}));
