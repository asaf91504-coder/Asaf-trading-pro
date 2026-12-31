import test from 'node:test';
import assert from 'node:assert/strict';
import {cryptoNewsIntent} from '../chat-crypto-news-intent.mjs';
import {ownerWebPilotLimit,ownerWebPilotQuestion,requestOwnerWebPilot,hostedAnswer} from '../server/owner-web-pilot.mjs';
const id='12345678-1234-1234-1234-123456789abc',member={id};
const env={ASAF_EXTERNAL_SERVICES_APPROVED:'true',ASAF_REDIS_REST_URL:'https://fixture.upstash.io',ASAF_REDIS_REST_TOKEN:'redis',ASAF_CHAT_OWNER_MEMBER_ID:id,ASAF_ADMIN_MEMBER_IDS:id,ASAF_PUBLIC_AUTH_ENABLED:'true',ASAF_AI_PROVIDER:'openai',ASAF_OPENAI_ENABLED:'true',OPENAI_API_KEY:'mock',ASAF_OWNER_OPENAI_WEB_PILOT_APPROVED:'true',ASAF_OWNER_OPENAI_WEB_PILOT_TOTAL:'10'};
const text='דוח חדש [2]';
const citation={type:'url_citation',start_index:0,end_index:7,url:'https://www.sec.gov/filings/123',title:'Source'};
const response=(annotations=[citation])=>({status:'completed',output:[{type:'web_search_call',status:'completed'},{type:'message',role:'assistant',content:[{type:'output_text',text,annotations}]}]});
test('pilot is disabled by default and accepts only a finite explicit total capped at one thousand',()=>{
 for(const v of [undefined,'0','1001','1e3',' 1','1.1','01000'])assert.equal(ownerWebPilotLimit({...env,ASAF_OWNER_OPENAI_WEB_PILOT_TOTAL:v}),0);
 assert.equal(ownerWebPilotLimit({...env,ASAF_OWNER_OPENAI_WEB_PILOT_APPROVED:undefined}),0);
 assert.equal(ownerWebPilotLimit(env),10);
 assert.equal(ownerWebPilotLimit({...env,ASAF_OWNER_OPENAI_WEB_PILOT_TOTAL:'1000'}),1000);
});
test('supports bounded public broad market, equities and crypto research, not private or price requests',()=>{
 for(const q of ['מה אתה חושב על השוק היום','What did Nvidia report in its latest earnings?','מה חדש בשוק הקריפטו?','What is the latest Bitcoin ETF news?'])assert.equal(ownerWebPilotQuestion(q),true,q);
 for(const q of ['tell me a joke','What is the current price?','כמה נסחרת NVDA עכשיו?','Earnings for me@example.com','מחיר המניה אחרי הדוח','earnings password=example','earnings '.repeat(1000)])assert.equal(ownerWebPilotQuestion(q),false,q);
});
test('current crypto moves route without a chart, while explicit chart and price requests do not',()=>{
 for(const q of ['מה קרה לביטקוין שהוא קורס ככה','למה הביטקוין ירד היום?', 'מדוע אתריום זינק?', 'Why did BTC fall today?','מה חדש בשוק הקריפטו?']){
  assert.equal(cryptoNewsIntent(q),true,q);
  assert.equal(ownerWebPilotQuestion(q),true,q);
 }
 for(const q of ['למה הביטקוין ירד לפי הגרף?', 'מה המחיר העדכני של ביטקוין?', 'What happened to NVDA today?', 'מה ההבדל בין ביטקוין לאתריום?', 'Why did BTC fall and what is the current price?', 'למה ביטקוין ירד ואיפה התמיכה?'])assert.equal(cryptoNewsIntent(q),false,q);
});
test('only verified links from valid annotations become numbered citations',()=>{
 assert.deepEqual(hostedAnswer(response()).sources,[{id:1,url:'https://www.sec.gov/filings/123',title:'Source'}]);
 assert.match(hostedAnswer(response()).answer,/\[1\]/);
 assert.doesNotMatch(hostedAnswer(response()).answer,/\[2\]/);
 for(const url of ['https://127.0.0.1/a','javascript:alert(1)','https://user:password@sec.gov/a','https://private.internal','https://www.sec.gov:9000/a'])assert.equal(hostedAnswer(response([{...citation,url}])),null,url);
 assert.equal(hostedAnswer(response([{...citation,end_index:999} ])),null);
 assert.equal(hostedAnswer({...response(),status:'incomplete'}),null);
});
test('eligibility and exhausted distributed allowance fail before any hosted search',async()=>{
 const unexpected=()=>assert.fail('unexpected outbound');
 assert.equal((await requestOwnerWebPilot({member:{id:'wrong'},env,run:unexpected,fetcher:unexpected})).status,503);
 assert.equal((await requestOwnerWebPilot({member,env,question:'personal advice',run:unexpected,fetcher:unexpected})).status,422);
 const cmds=[];const out=await requestOwnerWebPilot({member,env:{...env,ASAF_OWNER_OPENAI_WEB_PILOT_TOTAL:'1000'},question:'מה אתה חושב על השוק היום',run:async args=>{cmds.push(args);return cmds.length===1?1:0},fetcher:unexpected});
 assert.equal(out.status,429);assert.equal(out.code,'owner_web_search_quota_exhausted');
 assert.match(cmds[0][1],/owner-chat-burst/);
 assert.match(cmds[1][1],/owner-web-pilot/);
 assert.match(cmds[1][3],/ai:owner-web-pilot:v1$/);
 assert.equal(cmds[1][4],'1000');
});
test('one billed attempt is pre-reserved and carries only current question plus constrained instructions',async()=>{
 const calls=[],question='What did NVDA say in its latest earnings?';
 const result=await requestOwnerWebPilot({question,language:'he',member,env,run:async()=>1,fetcher:async(url,init)=>{
  calls.push({url,body:JSON.parse(init.body)});return Response.json(response());
 },chart:'LICENSED_CHART',history:'PRIVATE_HISTORY',symbol:'AAPL'});
 assert.equal(result.status,200);assert.equal(calls.length,1);
 const {url,body}=calls[0];
 assert.equal(url,'https://api.openai.com/v1/responses');
 assert.equal(body.input,question);
 assert.match(body.instructions,/Hebrew/);
 assert.equal(body.max_tool_calls,1);
 assert.equal(body.max_output_tokens,700);
 assert.deepEqual(body.tools,[{type:'web_search',search_context_size:'low',filters:{blocked_domains:['tradingview.com']}}]);
 assert.equal(body.store,false);
 assert.doesNotMatch(JSON.stringify(body),/LICENSED_CHART|PRIVATE_HISTORY|AAPL|12345678/);
});
import chat from '../netlify/functions/free-chat.mjs';
import auth from '../netlify/functions/auth.mjs';
import {fixture,seed,seedPaid,request,env as identityEnv,origin,prefix} from './identity-fixture.mjs';
import {renderChatText} from '../chat-text.mjs';

test('configured owner uses isolated hosted route and non-owner never gets access or provider calls',async()=>{
 const previous=process.env,originalFetch=globalThis.fetch,state=fixture(),calls=[];
 const owner=seed(state,'owner@example.test',id,'d'.repeat(64));
 const other=seed(state,'other@example.test','fedcbafe-fedc-fedc-fedc-fedcbafedcba','e'.repeat(64));
 process.env={...identityEnv,...env,ASAF_ADMIN_MEMBER_IDS:id+',fedcbafe-fedc-fedc-fedc-fedcbafedcba'};
 let allocated=0;
 globalThis.fetch=async (url,options)=>{
  const body=JSON.parse(options.body);
  if(url==='https://fixture.upstash.io'){
   if(body[0]==='EVAL'&&body[1].includes('owner-chat-burst'))return Response.json({result:1});
   if(body[0]==='EVAL'&&body[1].includes('owner-web-pilot'))return Response.json({result:++allocated<=2?1:0});
   return Response.json({result:await state.run(body)});
  }
  assert.equal(url,'https://api.openai.com/v1/responses');
  calls.push(body);
  return Response.json(response());
 };
 try{
  for(const [account,wants] of [[owner,true],[other,false]]){
   const result=await auth(new Request(origin+'/.netlify/functions/auth',{headers:{cookie:account.cookie}}));
   assert.equal((await result.json()).ownerHostedSearch===true,wants);
  }
  const payload={message:'מה חדש בשוק הקריפטו?',language:'he',webSearch:true,chartControl:true,symbol:'AAPL',source:'Twelve Data',useServerMarket:true,history:[{role:'user',content:'LICENSED_SECRET'}]};
  assert.notEqual((await chat(request('free-chat',payload,other.cookie))).status,200);
  const result=await chat(request('free-chat',payload,owner.cookie));
  assert.equal(result.status,200);
  const answer=await result.json();assert.equal(answer.webSearch.kind,'owner-hosted-search');assert.equal(answer.actions,undefined);assert.equal(answer.credits,undefined);
  const move={...payload,message:'מה קרה לביטקוין שהוא קורס ככה',webSearch:false,symbol:'COINLORE:BTCUSD',source:'CoinLore',useServerMarket:false,useServerCrypto:true};
  const memberWithoutSearch=await chat(request('free-chat',move,other.cookie));
  assert.equal(memberWithoutSearch.status,503);
  assert.equal((await memberWithoutSearch.json()).code,'crypto_news_search_unavailable');
  const withStaleChart=await chat(request('free-chat',move,owner.cookie));
  assert.equal(withStaleChart.status,200);
  assert.equal((await withStaleChart.json()).webSearch.kind,'owner-hosted-search');
  assert.equal(calls.at(-1).input,move.message);
  const exhausted=await chat(request('free-chat',move,owner.cookie));
  assert.equal(exhausted.status,429);
  const message=await exhausted.json();
  assert.equal(message.code,'owner_web_search_quota_exhausted');
  assert.doesNotMatch(message.error,/חודשית/);
  assert.equal(calls.length,2);
  delete process.env.ASAF_OWNER_OPENAI_WEB_PILOT_APPROVED;
  const withoutPilot=await chat(request('free-chat',move,owner.cookie));
  assert.equal(withoutPilot.status,503);
  assert.equal((await withoutPilot.json()).code,'crypto_news_search_unavailable');
  assert.equal(calls.length,2);
  assert.doesNotMatch(JSON.stringify(calls),/CoinLore|COINLORE/);
  assert.doesNotMatch(JSON.stringify(calls),/AAPL|LICENSED_SECRET|Twelve Data/);
 }finally{process.env=previous;globalThis.fetch=originalFetch;}
});
test('cited answer renders an inline link, rejecting model-written or unsafe links',()=>{
 const doc={createTextNode:text=>({text}),createElement:tag=>({tag})};
 const target={children:[],replaceChildren(){this.children=[]},append(...nodes){this.children.push(...nodes)}};
 renderChatText(target,'Answer [1] and [2] https://example.org [3]',doc,[{id:1,url:'https://sec.gov/filing'},{id:2,url:'javascript:alert(1)'}]);
 const anchors=target.children.filter(x=>x.tag==='a');
 assert.deepEqual(anchors,[{tag:'a',href:'https://sec.gov/filing',target:'_blank',rel:'noopener noreferrer',textContent:'[1]'}]);
 assert.ok(target.children.some(x=>x.text==='[3]'));
});

test('automatic public research covers known and unknown market facts, preserving consent and privacy',async()=>{
 const oldEnv=process.env,oldFetch=globalThis.fetch,state=fixture(),all=[],searches=[];
 const owner=seed(state,'owner@example.test',id,'d'.repeat(64));
 const other=seed(state,'other@example.test','fedcbafe-fedc-fedc-fedc-fedcbafedcba','e'.repeat(64));
 const legacy=seed(state,'legacy@example.test','12345678-aaaa-bbbb-cccc-123456789abc','a'.repeat(64));
 seedPaid(state,legacy,Date.now()+86400000);
 seedPaid(state,other,Date.now()+86400000);
 const recordKey=[...state.db.keys()].filter(k=>k.startsWith(prefix+'billing:account:')).at(-1);
 state.db.set(recordKey,JSON.stringify({...JSON.parse(state.db.get(recordKey)),planId:'starter',creditAnchor:Date.now()-1000}));
 process.env={...identityEnv,...env,ASAF_WEEKLY_CREDITS_ENABLED:'true',ASAF_MEMBER_OPENAI_WEB_APPROVED:'true',ASAF_MEMBER_OPENAI_WEB_MONTHLY_LIMIT:'5'};
 let reservations=0,bursts=0,memberAvailable=true,availableCredits=20,creditReservations=0,refunds=0;
 globalThis.fetch=async(url,options)=>{
  const body=JSON.parse(options.body);
  if(url==='https://fixture.upstash.io'){
   if(body[0]==='EVAL'&&body[1].includes('owner-chat-burst')){bursts++;return Response.json({result:1});}
   if(body[0]==='EVAL'&&body[1].includes('owner-web-pilot'))return Response.json({result:1});
   if(body[0]==='EVAL'&&body[1].includes('member-public-web')){reservations++;return Response.json({result:memberAvailable?1:0});}
   if(body[0]==='EVAL'&&body[1].includes('weekly-credit-reserve')){
    const amount=Number(body[5]);if(availableCredits<amount)return Response.json({result:-1});
    availableCredits-=amount;creditReservations++;return Response.json({result:amount});
   }
   if(body[0]==='EVAL'&&body[1].includes('weekly-credit-refund')){refunds++;return Response.json({result:1});}
   return Response.json({result:await state.run(body)});
  }
  assert.equal(url,'https://api.openai.com/v1/responses');
  all.push(body);
  if(body.tools){searches.push(body);return Response.json(response());}
  assert.match(body.instructions,/ASAF_NEEDS_PUBLIC_WEB/);
  const known=JSON.stringify(body.input).includes('ATR');
  return Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:known?'ATR measures average true range.':'ASAF_NEEDS_PUBLIC_WEB'}]}]});
 };
 try{
  const ask=(q,actor=owner,fields={})=>chat(request('free-chat',{message:q,language:'en',...fields},actor.cookie));
  const q1='What is ATR?';
  assert.equal((await (await ask(q1)).json()).webSearch.kind,'owner-hosted-search');assert.equal(searches[0].input,q1);
  assert.equal(searches.length,1);
  const q2='How do bonds described as make-whole callable differ from standard callable bonds?';
  const priorBursts=bursts;
  const fallback=await (await ask(q2,owner,{history:[{role:'user',content:'LICENSED_HISTORY_MARKER'}]})).json();
  assert.equal(fallback.webSearch.kind,'owner-hosted-search');
  assert.equal(searches.at(-1).input,q2);
  assert.equal(bursts-priorBursts,1);
  assert.doesNotMatch(JSON.stringify(searches),/LICENSED_HISTORY_MARKER/);
  const q3='What did NVDA announce in its latest earnings?';
  const fields={requestId:'67bcbafe-fedc-fedc-fedc-fedcbafedcba',symbol:'COINLORE:BTCUSD',source:'CoinLore',useServerCrypto:true};
  const needed=await ask(q3,other,fields);
  assert.equal(needed.status,428);
  const {maxCredits}=await needed.json();
  assert.equal(searches.length,2);
  const success=await (await ask(q3,other,{...fields,creditConsent:maxCredits})).json();
  assert.equal(success.webSearch.kind,'market-hosted-search');assert.equal(success.credits.charged,maxCredits);
  assert.equal(searches.at(-1).input,q3);
  assert.doesNotMatch(JSON.stringify(searches.at(-1)),/CoinLore|BTCUSD/);
  const replay=await (await ask(q3,other,{...fields,creditConsent:maxCredits})).json();
  assert.equal(replay.webSearch.kind,'market-hosted-search');
  assert.equal(searches.length,3);assert.equal(reservations,1);assert.equal(creditReservations,1);
  const legacyResponse=await ask(q3,legacy,{creditConsent:maxCredits});
  assert.equal(legacyResponse.status,403);assert.equal((await legacyResponse.json()).code,'web_search_credits_required');
  assert.equal(reservations,1);
  memberAvailable=false;
  assert.equal((await ask(q3,other,{creditConsent:maxCredits})).status,429);
  assert.equal(searches.length,3);assert.equal(refunds,1);
  availableCredits=0;memberAvailable=true;
  const noCredit=await ask(q3,other,{creditConsent:maxCredits});
  assert.equal(noCredit.status,402);assert.equal((await noCredit.json()).credits.charged,0);
  assert.equal(reservations,2);assert.equal(searches.length,3);
  delete process.env.ASAF_MEMBER_OPENAI_WEB_APPROVED;
  assert.equal((await ask(q3,other)).status,503);
  assert.equal(searches.length,3);
  assert.equal((await ask('Help me with my relationship and Bitcoin')).status,422);
  assert.equal(all.length,5);
 }finally{process.env=oldEnv;globalThis.fetch=oldFetch;}
});

test('the reported market-opinion question researches the web first for the owner and a trial customer',async()=>{
 const oldEnv=process.env,oldFetch=globalThis.fetch,state=fixture(),searches=[];
 const owner=seed(state,'owner@example.test',id,'d'.repeat(64));
 const customer=seed(state,'trial@example.test','fedcbafe-fedc-fedc-fedc-fedcbafedcba','e'.repeat(64));
 const now=Date.now();seedPaid(state,customer,now+86400000);
 const billingKey=[...state.db.keys()].find(key=>key.startsWith(prefix+'billing:account:'));
 state.db.set(billingKey,JSON.stringify({trialStartedAt:now-1000,trialEndsAt:now-1000+7*86400000,trialTotalCredits:50}));
 process.env={...identityEnv,...env,ASAF_WEEKLY_CREDITS_ENABLED:'true',ASAF_MEMBER_OPENAI_WEB_APPROVED:'true',ASAF_MEMBER_OPENAI_WEB_MONTHLY_LIMIT:'5'};
 let credits=0;
 globalThis.fetch=async(url,options)=>{
  const body=JSON.parse(options.body);
  if(url==='https://fixture.upstash.io'){
   if(body[0]==='EVAL'&&['owner-chat-burst','owner-web-pilot','member-public-web'].some(marker=>body[1].includes(marker)))return Response.json({result:1});
   if(body[0]==='EVAL'&&body[1].includes('weekly-credit-reserve')){credits++;return Response.json({result:Number(body[5])});}
   return Response.json({result:await state.run(body)});
  }
  assert.equal(url,'https://api.openai.com/v1/responses');assert.ok(body.tools,'Current market opinions must search before generating an answer');
  searches.push(body);assert.match(body.instructions,/U\.S\. stock market/);assert.match(body.instructions,/latest completed session/);
  return Response.json(response());
 };
 try{
  const payload={requestId:'aabbccdd-1234-4234-9234-112233445566',message:'מה אתה חושב על השוק',language:'he',symbol:'AAPL',source:'Intrinio',image:'PRIVATE_IMAGE',history:[{role:'user',content:'PRIVATE_HISTORY'}]};
  const ownerResponse=await chat(request('free-chat',payload,owner.cookie));assert.equal(ownerResponse.status,200);assert.equal((await ownerResponse.json()).webSearch.kind,'owner-hosted-search');
  const quote=await chat(request('free-chat',payload,customer.cookie));assert.equal(quote.status,428);assert.equal(searches.length,1);
  const {maxCredits}=await quote.json();
  const result=await chat(request('free-chat',{...payload,creditConsent:maxCredits},customer.cookie));assert.equal(result.status,200);
  const answer=await result.json();assert.equal(answer.webSearch.kind,'market-hosted-search');assert.equal(answer.credits.charged,maxCredits);assert.equal(answer.analysisContext,null);
  assert.equal(searches.length,2);assert.equal(credits,1);assert.ok(searches.every(body=>body.input===payload.message));
  assert.doesNotMatch(JSON.stringify(searches),/AAPL|Intrinio|PRIVATE_IMAGE|PRIVATE_HISTORY/);
 }finally{process.env=oldEnv;globalThis.fetch=oldFetch;}
});

test('a stalled public research answer switches to one search within three seconds, not after user cancellation',async t=>{
 const oldEnv=process.env,oldFetch=globalThis.fetch,state=fixture(),calls=[];
 const owner=seed(state,'owner@example.test',id,'f'.repeat(64));
 process.env={...identityEnv,...env};
 t.mock.timers.enable({apis:['setTimeout']});
 let started;
 globalThis.fetch=async(url,options)=>{
  const body=JSON.parse(options.body);
  if(url==='https://fixture.upstash.io'){
   if(body[0]==='EVAL'&&(body[1].includes('owner-chat-burst')||body[1].includes('owner-web-pilot')))return Response.json({result:1});
   return Response.json({result:await state.run(body)});
  }
  assert.equal(url,'https://api.openai.com/v1/responses');
  if(body.tools){
   calls.push(['search',body.input]);
   return Response.json(response());
  }
  calls.push(['model']);
  return new Promise((resolve,reject)=>{
   options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true});
   started();
  });
 };
 const q='How do bonds described as make-whole callable differ from standard callable bonds?';
 try{
  const reached=new Promise(resolve=>{started=resolve});
  const pending=chat(request('free-chat',{message:q,language:'en'},owner.cookie));
  await reached;
  t.mock.timers.tick(3000);
  const result=await pending;
  assert.equal(result.status,200);
  assert.equal((await result.json()).webSearch.kind,'owner-hosted-search');
  assert.deepEqual(calls,[['model'],['search',q]]);
  const cancelled=new AbortController();
  const reachedAgain=new Promise(resolve=>{started=resolve});
  const pendingAgain=chat(new Request(request('free-chat',{message:q,language:'en'},owner.cookie),{signal:cancelled.signal}));
  await reachedAgain;
  cancelled.abort();
  t.mock.timers.tick(3000);
  assert.equal((await pendingAgain).status,502);
  assert.deepEqual(calls,[['model'],['search',q],['model']]);
 }finally{t.mock.timers.reset();process.env=oldEnv;globalThis.fetch=oldFetch;}
});

test('inline citation targets survive stored replies without raw metadata entering model history',async()=>{
 const {cleanChatMessage}=await import('../chat-history-core.mjs');
 const {selectConversationMessages}=await import('../conversation-context.mjs');
 const m=cleanChatMessage({role:'assistant',content:'Verified answer [1]',citationSources:[{id:1,url:'https://sec.gov/filing',excerpt:'private snippet'},{id:2,url:'javascript:alert(1)'}]},'assistant');
 assert.deepEqual(m.citationSources,[{id:1,url:'https://sec.gov/filing'}]);
 assert.doesNotMatch(JSON.stringify(selectConversationMessages([m])),/sec\.gov|citationSources|private snippet/);
});

test('a hosted answer citing restricted TradingView material is not displayed',()=>{
 const tv={...citation,url:'https://il.tradingview.com/symbols/TASE-TEVA/'};
 assert.equal(hostedAnswer(response([citation,tv])),null);
});
