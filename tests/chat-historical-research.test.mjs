import test from 'node:test';
import assert from 'node:assert/strict';
import chat from '../netlify/functions/free-chat.mjs';
import {env,fixture,prefix,request,seed,seedPaid} from './identity-fixture.mjs';

const user=content=>({role:'user',content});
const assistant={role:'assistant',content:'PRIVATE_DRAFT'};
const nasdaq='מתי הנאסד״ק ירד ב־20% מהשיא?';
const last='לפעם האחרונה',retry='למה אתה לא מחפש באינטרנט ?';

// Exercise the authenticated handler, including the separate research request.
// All storage, completion and search calls are in memory.
function setup(t,{member=false,draft='Ordinary model response.'}={}){
 const state=fixture(),ownerId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
 const actor=seed(state,'tester@example.test',member?'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb':ownerId);
 const previous=process.env,searches=[],drafts=[];
 t.after(()=>{process.env=previous});
 process.env={...env,ASAF_CHAT_OWNER_MEMBER_ID:ownerId,ASAF_ADMIN_MEMBER_IDS:ownerId,
  ASAF_AI_PROVIDER:'openai',ASAF_OPENAI_ENABLED:'true',OPENAI_API_KEY:'mock',
  ASAF_OWNER_OPENAI_WEB_PILOT_APPROVED:'true',ASAF_OWNER_OPENAI_WEB_PILOT_TOTAL:'10'};
 if(member){
  Object.assign(process.env,{ASAF_WEEKLY_CREDITS_ENABLED:'true',ASAF_MEMBER_OPENAI_WEB_APPROVED:'true',ASAF_MEMBER_OPENAI_WEB_MONTHLY_LIMIT:'5'});
  seedPaid(state,actor,Date.now()+86400000);
  const key=[...state.db.keys()].find(k=>k.startsWith(prefix+'billing:account:'));
  state.db.set(key,JSON.stringify({...JSON.parse(state.db.get(key)),planId:'starter',creditAnchor:Date.now()-1000}));
 }
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  const body=JSON.parse(init.body);
  if(url===env.ASAF_REDIS_REST_URL){
   if(body[0]==='EVAL'&&/owner-chat-burst|owner-web-pilot|member-public-web/.test(body[1]))return Response.json({result:1});
   if(body[0]==='EVAL'&&body[1].includes('weekly-credit-reserve'))return Response.json({result:Number(body[5])});
   return Response.json({result:await state.run(body)});
  }
  assert.equal(url,'https://api.openai.com/v1/responses');
  const search=!!body.tools;
  (search?searches:drafts).push(body);
  const result=search?{text:'Verified historical event.',annotations:[{type:'url_citation',start_index:0,end_index:8,url:'https://fred.stlouisfed.org/data/NASDAQCOM',title:'FRED'}]}:{text:draft};
  return Response.json({status:'completed',output:[
   ...(search?[{type:'web_search_call',status:'completed'}]:[]),
   {type:'message',role:'assistant',content:[{type:'output_text',...result}]}
  ]});
 });
 const ask=(message,history=[],extra={})=>chat(request('free-chat',{message,language:'he',history,...extra},actor.cookie));
 async function research(...args){
  const before=searches.length,response=await ask(...args),data=await response.json();
  assert.equal(response.status,200,JSON.stringify(data));
  assert.equal(searches.length,before+1,args[0]);
  assert.equal(data.webSearch?.kind,member?'market-hosted-search':'owner-hosted-search');
  assert.match(data.answer,/\[1\]/);
  assert.doesNotMatch(JSON.stringify(searches.at(-1)),/PRIVATE_|tester@example|asaf_session|Twelve Data/);
  return searches.at(-1).input;
 }
 return {ask,research,searches,drafts};
}

test('Nasdaq drawdown retains the threshold through a time clarification and explicit search request',async t=>{
 const {research,drafts}=setup(t);
 const history=[user('my portfolio PRIVATE_HOLDINGS'),user(nasdaq),assistant];
 for(const [message,prior] of [[nasdaq,[]],[last,history],[retry,[...history,user(last),assistant]]]){
  const query=await research(message,prior,{chartToolReceipt:'PRIVATE_RECEIPT'});
  assert.match(query,/נאסד|nasdaq/iu);
  assert.match(query,/20/);
  if(message!==nasdaq)assert.match(query,/אחרונ|לאחרונה|last|latest|most recent/iu);
 }
 assert.equal(drafts.length,0);
});

test('a new stock takes precedence over earlier stocks and the active chart',async t=>{
 const {research}=setup(t);
 const history=[user(nasdaq),assistant],earlier=[];
 for(const ticker of ['AAPL','NVDA','MU','RKLB']){
  const question='מתי בפעם האחרונה '+ticker+' ירדה 15% מהשיא?';
  const query=await research(question,history,{symbol:'MSFT',chartToolReceipt:'PRIVATE_CHART'});
  assert.ok(query.includes(ticker),query);
  assert.match(query,/15/);
  assert.doesNotMatch(query,/נאסד|MSFT|20%/);
  for(const previous of earlier)assert.ok(!query.includes(previous),query);
  earlier.push(ticker);
  history.push(user(question),assistant);
 }
});

test('members can request the same historical follow-up after consent without duplicate searches on replay',async t=>{
 const {ask,research,searches}=setup(t,{member:true});
 const history=[user('מתי מניית ONDS ירדה 20% מהשיא?'),assistant,user(last),assistant];
 const fields={requestId:'12345678-aaaa-bbbb-cccc-123456789abc'};
 const quote=await ask(retry,history,fields);
 assert.equal(quote.status,428);assert.equal(searches.length,0);
 const approved={...fields,creditConsent:(await quote.json()).maxCredits};
 assert.match(await research(retry,history,approved),/ONDS/);
 const replay=await (await ask(retry,history,approved)).json();
 assert.equal(replay.request.replayed,true);assert.equal(searches.length,1);
});

test('TASE drawdown searches preserve the listing and percentage without a prior US holding',async t=>{
 const {research}=setup(t);
 const question='מתי בפעם האחרונה TASE:TEVA ירדה 20% מהשיא?';
 const history=[user('PRIVATE_HOLDING NYSE:TEVA'),assistant];
 for(const [message,prior] of [[question,history],[retry,[...history,user(question),assistant]]]){
  const query=await research(message,prior);
  assert.match(query,/TASE:TEVA/);assert.match(query,/20/);assert.doesNotMatch(query,/NYSE:TEVA/);
 }
});

test('a Hebrew missing-evidence draft triggers one isolated search on a public finance question',async t=>{
 const draft='אין לי כאן נתונים היסטוריים מאומתים לקבוע את התאריך. PRIVATE_DRAFT';
 const {research,drafts}=setup(t,{draft});
 const query=await research('איזו השפעה הייתה לאינפלציה על אג״ח ממשלתיות?',[assistant]);
 assert.equal(drafts.length,1);assert.match(query,/אינפלציה/);
});

test('clarifications cannot bridge a private, technical or unrelated topic to an older public question',async t=>{
 const {ask,searches}=setup(t);
 for(const barrier of ['my portfolio contains NVDA','המייל שלי הוא tester@example.test','איפה הסטופ של AAPL?','tell me a joke']){
  const history=[user(nasdaq),assistant,user(barrier),assistant];
  await ask(last,history);
  await ask(retry,[...history,user(last),assistant]);
  assert.equal(searches.length,0,barrier);
 }
});

test('a subjectless historical follow-up reuses one ticker, supersedes old percentages and respects intervening turns',async t=>{
 const {research}=setup(t);
 for(const ticker of ['MU','TASE:TEVA','AHL.PR.F','ATR']){
  const subject=[user('מתי NVDA ירדה 45% מהשיא?'),assistant,user(ticker),assistant];
  const event='מתי היא ירדה ב־20% מהשיא?';
  for(const [message,history] of [[event,subject],[last,[...subject,user(event),assistant]]]){
   const question=await research(message,history);
   assert.ok(question.includes(ticker),question);
   assert.match(question,/20%/);assert.doesNotMatch(question,/45%|NVDA/);
  }
 }
});

test('a literal IT ticker wins over the English pronoun and an earlier stock',async t=>{
 const {research}=setup(t);
 const history=[user('NVDA'),assistant];
 const explicit=await research('When did IT last drop 20% from its peak?',history);
 assert.match(explicit,/\bIT\b/);assert.doesNotMatch(explicit,/NVDA/);
 const followup=await research('When did it last drop 20% from its peak?',history);
 assert.match(followup,/NVDA/);
});

test('issuer questions preserve dates and only the current company through automatic research',async t=>{
 const {research,drafts}=setup(t);
 for(const ticker of ['NVDA','TASE:TEVA']){
  const prior=[user('AAPL'),assistant,user(ticker),assistant];
  for(const msg of ['מתי הדוח האחרון שלה?','מה היו ההכנסות שלה ברבעון האחרון?','מתי היא דיווחה בפעם האחרונה?','What was its revenue in 2019?']){
   const input=await research(msg,prior);
   assert.ok(input.includes(ticker),input);
   assert.doesNotMatch(input,/AAPL/);
   if(msg.includes('2019'))assert.match(input,/2019/);
   if(msg.includes('רבעון'))assert.match(input,/quarter|רבעון/);
  }
 }
 assert.equal(drafts.length,0);
});

test('the automatic search status is separate from manual search and exposes no allowance or credentials',async t=>{
 setup(t,{member:true});
 const {default:health}=await import('../netlify/functions/health.mjs');
 const data=await (await health(new Request('https://example.test/health'))).json();
 assert.equal(data.automaticMarketSearchConfigured,true);
 assert.equal(data.ownerMarketSearchConfigured,true);
 assert.equal(data.webSearchEnabled,false);
 assert.doesNotMatch(JSON.stringify(data),/mock|upstash|api.key|owner.member|pilot.total|monthly.limit/i);
});
