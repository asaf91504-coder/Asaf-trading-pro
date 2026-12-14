import test from 'node:test';
import assert from 'node:assert/strict';
import chat from '../netlify/functions/free-chat.mjs';
import {marketSnapshotKey} from '../server/market-feed.mjs';
import {env as identityEnv,fixture,seed,request} from './identity-fixture.mjs';

const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const env={...identityEnv,ASAF_CHAT_OWNER_MEMBER_ID:id,ASAF_ADMIN_MEMBER_IDS:id,ASAF_AI_PROVIDER:'openai',ASAF_OPENAI_ENABLED:'true',OPENAI_API_KEY:'mock',ASAF_MARKET_ENABLED:'true',ASAF_MARKET_DISPLAY_LICENSE_CONFIRMED:'true',ASAF_MARKET_PUBLIC_LICENSE_CONFIRMED:'true',ASAF_MARKET_AI_LICENSE_CONFIRMED:'true',ASAF_TWELVE_OPENAI_LICENSE_CONFIRMED:'true',ASAF_MARKET_DELAY_MINUTES:'0',ASAF_MARKET_ALLOWED_SYMBOLS:'MU,AAPL',TWELVE_DATA_API_KEY:'mock'};
async function withOpinion(run,{patch={},failModel=false,cold=false,stale=false}={}){
 const previous=process.env,original=globalThis.fetch,state=fixture(),owner=seed(state,'owner@example.test',id,'a'.repeat(64)),calls=[],providerCalls=[];
 process.env={...env,...patch};
 const receivedAt=new Date(Date.now()-(stale?16*60000:100)).toISOString(),bars=Array.from({length:40},(_,i)=>({date:new Date(Date.UTC(2026,8,1+i)).toISOString().slice(0,10),open:100+i,high:102+i,low:99+i,close:101+i,volume:1000}));
 const cachedBars=stale?bars.map(bar=>({...bar,open:bar.open+1000,high:bar.high+1000,low:bar.low+1000,close:bar.close+1000})):bars;
 if(!cold)state.db.set(marketSnapshotKey('MU','1day',env),JSON.stringify({symbol:'MU',interval:'1day',bars:cachedBars,receivedAt,coverage:'daily consolidated',delayMinutes:0}));
 globalThis.fetch=async(url,options)=>{
  if(String(url)==='https://test.upstash.io'){
   const command=JSON.parse(options.body);
   if(command[0]==='EVAL'&&command[1].includes('owner-chat-burst'))return Response.json({result:1});
   return Response.json({result:await state.run(command)});
  }
  if(String(url).startsWith('https://api.twelvedata.com/time_series?')){
   providerCalls.push(new URL(url).searchParams.get('symbol'));
   return Response.json({meta:{symbol:'MU',interval:'1day',exchange_timezone:'America/New_York',currency:'USD'},values:bars.slice().reverse().map(bar=>({datetime:bar.date,open:String(bar.open),high:String(bar.high),low:String(bar.low),close:String(bar.close),volume:String(bar.volume)}))});
  }
  assert.equal(String(url),'https://api.openai.com/v1/responses','No chart rendering or alternate provider call');
  calls.push(JSON.parse(options.body));
  return failModel?Response.json({error:{}},{status:503}):Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'MU נראית חיובית מעל MA20, אך ממתינים לאישור פריצה. הנתונים מתייחסים לנר היומי שסופק.'}]}]});
 };
 const ask=(fields={},authenticated=true)=>chat(request('free-chat',{message:'מה אתה חושב עליה MU',answerFormat:'text-opinion',symbol:'MU',language:'he',...fields},authenticated?owner.cookie:''));
 try{await run({ask,calls,bars,receivedAt,state,providerCalls})}finally{process.env=previous;globalThis.fetch=original}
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
