import test from 'node:test';
import assert from 'node:assert/strict';
import chat from '../netlify/functions/free-chat.mjs';
import {fixture,seed,seedPaid,request,env as identityEnv,prefix} from './identity-fixture.mjs';

const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',otherId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const question='What are the risks of callable bonds for investors?';
const configured={...identityEnv,ASAF_REDIS_REST_URL:'https://fixture.upstash.io',ASAF_CHAT_OWNER_MEMBER_ID:id,ASAF_ADMIN_MEMBER_IDS:id,ASAF_AI_PROVIDER:'openai',ASAF_OPENAI_ENABLED:'true',OPENAI_API_KEY:'mock',ASAF_OWNER_OPENAI_WEB_PILOT_APPROVED:'true',ASAF_OWNER_OPENAI_WEB_PILOT_TOTAL:'10'};
const completion=text=>Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]});
const searched=()=>Response.json({status:'completed',output:[{type:'web_search_call',status:'completed'},{type:'message',role:'assistant',content:[{type:'output_text',text:'Callable bonds can be redeemed early by the issuer.',annotations:[{type:'url_citation',start_index:0,end_index:14,url:'https://www.sec.gov/investor/bonds',title:'SEC'}]}]}]});
async function runCase(runner,{model='I do not have enough information to answer reliably.',searchFails=false,member=false,noCredits=false,searchEnabled=true}={}){
 const oldEnv=process.env,oldFetch=globalThis.fetch,state=fixture(),calls=[],searches=[];let bursts=0,reservations=0,creditReservations=0,refunds=0;
 process.env={...configured,...(!searchEnabled?{ASAF_OWNER_OPENAI_WEB_PILOT_APPROVED:'false'}:{}),...(member?{ASAF_WEEKLY_CREDITS_ENABLED:'true',ASAF_MEMBER_OPENAI_WEB_APPROVED:'true',ASAF_MEMBER_OPENAI_WEB_MONTHLY_LIMIT:'5'}:{})};
 const owner=seed(state,'owner@example.test',id,'d'.repeat(64)),other=seed(state,'other@example.test',otherId,'e'.repeat(64));
 seedPaid(state,other,Date.now()+86400000);
 const billingKey=[...state.db.keys()].find(k=>k.startsWith(prefix+'billing:account:'));
 state.db.set(billingKey,JSON.stringify({...JSON.parse(state.db.get(billingKey)),planId:'starter',creditAnchor:Date.now()-1000}));
 globalThis.fetch=async(url,init)=>{
  const body=JSON.parse(init.body);
  if(url==='https://fixture.upstash.io'){
   if(body[0]==='EVAL'&&body[1].includes('owner-chat-burst')){bursts++;return Response.json({result:1})}
   if(body[0]==='EVAL'&&(body[1].includes('owner-web-pilot')||body[1].includes('member-public-web'))){reservations++;return Response.json({result:1})}
   if(body[0]==='EVAL'&&body[1].includes('weekly-credit-reserve')){creditReservations++;return Response.json({result:noCredits?-1:Number(body[5])})}
   if(body[0]==='EVAL'&&body[1].includes('weekly-credit-refund')){refunds++;return Response.json({result:1})}
   return Response.json({result:await state.run(body)});
  }
  assert.equal(url,'https://api.openai.com/v1/responses');
  if(body.tools){searches.push(body);return searchFails?Response.json({error:{}},{status:503}):searched()}
  calls.push(body);
  if(typeof model==='function')return model({body,init});
  if(model instanceof Error)throw model;
  if(model==='provider-error')return Response.json({error:{}},{status:503});
  return completion(model);
 };
 const ask=(message=question,fields={},actor=member?other:owner)=>chat(request('free-chat',{message,language:'en',...fields},actor?.cookie||''));
 try{await runner({ask,state,owner,other,calls,searches,counts:()=>({bursts,reservations,creditReservations,refunds})})}
 finally{process.env=oldEnv;globalThis.fetch=oldFetch}
}

test('unclear public answers switch once to isolated cited research without copying the draft or history',async()=>{
 await runCase(async({ask,calls,searches,counts})=>{
  const response=await ask(question,{history:[{role:'assistant',content:'PRIVATE_ASSISTANT_MARKER'}]}),data=await response.json();
  assert.equal(response.status,200,JSON.stringify(data));assert.equal(data.webSearch.kind,'owner-hosted-search');assert.equal(calls.length,1);assert.equal(searches.length,1);assert.equal(searches[0].input,question);
  assert.doesNotMatch(JSON.stringify(searches),/PRIVATE_ASSISTANT_MARKER|enough information|Twelve Data/);assert.equal(counts().bursts,1);assert.equal(counts().reservations,1);assert.match(data.answer,/\[1\]/);
 });
});

test('empty responses and model service failures use a single search, and a failed search is never repeated',async()=>{
 for(const model of ['', 'provider-error',new Error('model connection failed')])await runCase(async({ask,calls,searches})=>{
  const response=await ask(),data=await response.json();assert.equal(response.status,200,JSON.stringify(data));assert.equal(data.webSearch.kind,'owner-hosted-search');assert.equal(calls.length,1);assert.equal(searches.length,1);
 },{model});
 await runCase(async({ask,calls,searches})=>{
  const response=await ask(),data=await response.json();assert.ok(response.status>=400);assert.equal(data.answer,undefined);assert.equal(calls.length,1);assert.equal(searches.length,1);
 },{model:'provider-error',searchFails:true});
});

test('public facts require one cited lookup even for a confident draft, regardless of client flags',async()=>{
 await runCase(async({ask,calls,searches})=>{
  const response=await ask(question,{answerClear:false,needsResearch:true,forceWebSearch:true}),data=await response.json();assert.equal(response.status,200);assert.match(data.answer,/redeem/);assert.equal(calls.length,1);assert.equal(searches.length,1);assert.equal(searches[0].input,question);assert.equal(data.webSearch.kind,"owner-hosted-search");
 },{model:'Callable bonds let the issuer redeem the debt before maturity, creating reinvestment risk for investors.'});
});

test('historical facts and explicit searches go straight to one hosted lookup without a draft',async()=>{
 for(const [message,language,symbol,year] of [
  ['מה היו ההכנסות של NVDA בשנת 2019?','he','NVDA','2019'],
  ['What were AAPL’s historical earnings in 2020?','en','AAPL','2020'],
  ['תחפש באינטרנט מה ההכנסות של NVDA','he','NVDA'],
  ['Search the web for AAPL earnings','en','AAPL']
 ])await runCase(async({ask,calls,searches,counts})=>{
  const response=await ask(message,{language,history:[{role:'assistant',content:'PRIVATE_OLD_ANSWER'}]});
  const data=await response.json();
  assert.equal(response.status,200,JSON.stringify(data));
  assert.equal(calls.length,0,message);
  assert.equal(searches.length,1,message);
  assert.equal(counts().reservations,1);
  assert.ok(searches[0].input.includes(symbol),message);
  if(year)assert.ok(searches[0].input.includes(year),message);
  assert.doesNotMatch(JSON.stringify(searches),/PRIVATE_OLD_ANSWER/);
  assert.equal(data.webSearch?.kind,'owner-hosted-search');
 },{model:'A plausible draft should never be generated.'});
});

test('missing factual evidence in either language triggers one isolated search, without exposing the draft',async()=>{
 for(const [language,model] of [
  ['he','אין ברשותי נתונים היסטוריים מאומתים כדי להשיב על השאלה.'],
  ['he','אין לי כאן תשובה מאומתת לשאלה הזאת.'],
  ['en','I have no access to historical data for this issuer.'],
  ['en','I am unable to provide a verified answer from the supplied information.']
 ])await runCase(async({ask,calls,searches,counts})=>{
  const message=language==='he'?'מה הסיכון באיגרת חוב ניתנת לפדיון?':question;
  const response=await ask(message,{language}),data=await response.json();
  assert.equal(response.status,200,JSON.stringify(data));
  assert.equal(calls.length,1,model);
  assert.equal(searches.length,1,model);
  assert.equal(counts().reservations,1);
  assert.equal(searches[0].input,message);
  assert.ok(!JSON.stringify(searches).includes(model));
  assert.equal(data.webSearch?.kind,'owner-hosted-search');
  assert.match(data.answer,/\[1\]/);
 },{model});
});

test('failed historical lookups do not retry or substitute a draft',async()=>{
 await runCase(async({ask,calls,searches,counts})=>{
  const response=await ask('מה היו ההכנסות של NVDA בשנת 2019?',{language:'he'});
  assert.ok(response.status>=400);
  assert.equal((await response.json()).answer,undefined);
  assert.equal(calls.length,0);
  assert.equal(searches.length,1);
  assert.equal(counts().reservations,1);
 },{searchFails:true});
});

test('expedited public searches never forward private holdings, account numbers or chart analysis',async()=>{
 for(const message of [
  'מה היו ההכנסות של NVDA בשנת 2019? מספר החשבון שלי 123456',
  'Search the web for AAPL earnings and how they affect my portfolio.',
  'תחפש באינטרנט את הסטופ של NVDA לפי הגרף שלי',
  'What was the RSI of AAPL in 2020?'
 ])await runCase(async({ask,searches,counts})=>{
  const response=await ask(message,{history:[{role:'user',content:question}]});
  assert.equal(searches.length,0,message);
  assert.equal(counts().reservations,0);
  assert.equal((await response.json()).webSearch?.kind,undefined);
 },{model:'I have no access to historical data for this issuer.'});
});

test('a corrective follow-up researches only the nearest eligible public user question',async()=>{
 for(const correction of ['לא נכון','That is incorrect.'])await runCase(async({ask,calls,searches})=>{
  const response=await ask(correction,{symbol:'AAPL',source:'CoinLore',useServerCrypto:true,chartToolReceipt:'PRIVATE_CHART_MARKER',history:[{role:'user',content:question},{role:'assistant',content:'PRIVATE_ASSISTANT_MARKER'}]}),data=await response.json();
  assert.equal(response.status,200,JSON.stringify(data));assert.equal(data.webSearch.kind,'owner-hosted-search');assert.equal(calls.length,0);assert.equal(searches.length,1);assert.ok(searches[0].input.includes(question));
  assert.doesNotMatch(JSON.stringify(searches),/PRIVATE_ASSISTANT_MARKER|PRIVATE_CHART_MARKER|CoinLore|AAPL/);
 });
});

test('corrections cannot skip a newer chart or private question to search an earlier public topic',async()=>{
 for(const current of ['Analyze the current stock chart and show entry and stop levels.','What is the risk in my portfolio?'])await runCase(async({ask,searches})=>{
  const response=await ask('That is incorrect.',{history:[{role:'user',content:question},{role:'assistant',content:'older answer'},{role:'user',content:current},{role:'assistant',content:'latest answer'}]});
  assert.equal(searches.length,0);assert.notEqual((await response.json()).webSearch?.kind,'owner-hosted-search');
 });
});

test('concrete chart analysis stays with supplied candles and never scrapes web entry or stop levels',async()=>{
 const bars=Array.from({length:30},(_,i)=>({date:new Date(Date.UTC(2026,8,i+1)).toISOString().slice(0,10),open:100,high:102,low:99,close:101,volume:1000}));
 await runCase(async({ask,calls,searches})=>{
  const response=await ask('נתח את הגרף הנוכחי והצג נקודת כניסה וסטופ עם התנאים לתרחיש',{symbol:'AAPL',source:'CSV',interval:'1day',bars}),data=await response.json();
  assert.ok(response.status>=400);assert.equal(data.answer,undefined);assert.equal(calls.length,1,JSON.stringify(data));assert.equal(searches.length,0);
 },{model:'provider-error'});
});


test('licensed-source gates and attached chart images cannot be bypassed by an eligible public question',async()=>{
 await runCase(async({ask,calls,searches})=>{
  const response=await ask(question,{symbol:'AAPL',source:'Twelve Data',useServerMarket:true}),data=await response.json();
  assert.equal(response.status,403);assert.equal(data.code,'ai_provider_license_pending');assert.equal(calls.length,0);assert.equal(searches.length,0);
 });
 await runCase(async({ask,calls,searches})=>{
  const response=await ask(question,{image:'data:image/png;base64,'+Buffer.from('fixtureimage').toString('base64')}),data=await response.json();
  assert.ok(response.status>=400);assert.equal(data.answer,undefined);assert.equal(calls.length,1);assert.equal(searches.length,0);
 },{model:'provider-error'});
});

test('user cancellation blocks search even when the model resolves to an uncertain answer after cancellation',async()=>{
 let cancel;
 await runCase(async({owner,calls,searches})=>{
  const controller=new AbortController();cancel=()=>controller.abort();
  const response=await chat(new Request(request('free-chat',{message:question,language:'en'},owner.cookie),{signal:controller.signal}));
  assert.equal(calls.length,1);assert.equal(searches.length,0);await response.json();
 },{model:()=>{cancel();return completion('I do not have enough information to answer reliably.')}});
});

test('unauthenticated requests and disabled search cannot acquire a research allowance',async()=>{
 await runCase(async({ask,calls,searches,counts})=>{
  const response=await ask(question,{},null);assert.equal(response.status,401);assert.equal(calls.length,0);assert.equal(searches.length,0);assert.equal(counts().reservations,0);
 });
 await runCase(async({ask,searches})=>{assert.equal((await ask()).status,200);assert.equal(searches.length,0)},{searchEnabled:false});
});

test('member automatic recovery keeps consent, credit reservation, idempotency and refund gates',async()=>{
 await runCase(async({ask,calls,searches,counts})=>{
  const fields={requestId:'12345678-aaaa-bbbb-cccc-123456789abc'},quote=await ask(question,fields),data=await quote.json();assert.equal(quote.status,428);assert.equal(calls.length,0);assert.equal(searches.length,0);
  const authorized={...fields,creditConsent:data.maxCredits};
  const response=await ask(question,authorized),answer=await response.json();assert.equal(response.status,200,JSON.stringify(answer));assert.equal(answer.webSearch.kind,'market-hosted-search');assert.equal(answer.credits.charged,data.maxCredits);assert.equal(counts().creditReservations,1);assert.equal(searches.length,1);
  const replay=await (await ask(question,authorized)).json();assert.equal(replay.request.replayed,true);assert.equal(calls.length,1);assert.equal(searches.length,1);assert.equal(counts().creditReservations,1);
 },{member:true});
 await runCase(async({ask,calls,searches,counts})=>{
  const quote=await (await ask()).json(),response=await ask(question,{creditConsent:quote.maxCredits}),data=await response.json();assert.ok(response.status>=400);assert.equal(data.answer,undefined);assert.equal(calls.length,1);assert.equal(searches.length,1);assert.equal(counts().refunds,1);
 },{member:true,searchFails:true});
 await runCase(async({ask,calls,searches})=>{
  const quote=await (await ask()).json(),response=await ask(question,{creditConsent:quote.maxCredits});assert.equal(response.status,402);assert.equal(calls.length,0);assert.equal(searches.length,0);
 },{member:true,noCredits:true});
});

test('issuer references use just the selected public ticker, never a default chart or unrelated conversation',async()=>{
 await runCase(async({ask,searches,calls})=>{
  const q='מה המניה הזאת עושה';
  const missing=await ask(q,{symbol:'SPY',source:'none'});
  assert.equal(missing.status,422);
  assert.equal((await missing.json()).code,'issuer_required');
  assert.equal(searches.length,0);
  assert.equal(calls.length,0);
  for(const [fields,expected] of [
   [{symbol:'INDO',receivedAt:'2026-12-30T18:00:00Z',history:[{role:'user',content:'NVDA'}]},'INDO'],
   [{history:[{role:'user',content:'NVDA'},{role:'assistant',content:'PRIVATE_ASSISTANT_MARKER'}]},'NVDA']
  ]){
   const response=await ask(q,fields);
   assert.equal(response.status,200,JSON.stringify(await response.clone().json()));
   assert.equal(searches.at(-1).input,q+' ('+expected+')');
   assert.match(searches.at(-1).instructions,/business profile/);
   assert.doesNotMatch(JSON.stringify(searches.at(-1)),/PRIVATE_ASSISTANT_MARKER|2026-12-30T18:00:00Z/);
  }
  assert.equal(searches.length,2);
 });
});

test('supplied operands beat ticker guesses, scanner filters and hosted search',async()=>{
 await runCase(async({ask,calls,searches})=>{
  for(const [message,values] of [["מניה ב־100 דולר יורדת ב־20% ובאותו זמן הדולר מתחזק ב־12% מול השקל. איזו תשואה שקלית נוצרה וכמה על המניה לעלות בדולרים כדי לחזור לאיזון בשקלים אם המטבע לא משתנה עוד?", ["-10.4%", "11.6071%"]], ["סוחר מסכן 250 דולר בעסקת לונג. כניסה 50, ATR של 1.4, סטופ 2 ATR מתחת לכניסה ועלות הלוך חזור 0.15 דולר למניה. כמה מניות שלמות לכל היותר ומה ההפסד אם הביצוע בפועל ב־46?", ["84 מניות", "348.6"]], ["חברה עם רווח נקי 120 מיליון ו־60 מיליון מניות קונה בחזרה 10 מיליון מניות באמצעות חוב של 300 מיליון בריבית 8% לשנה. מס 25%, הריבית מוכרת. מה הרווח למניה אחרי שנה שלמה ובכמה אחוזים השתנה?", ["2.04", "2%"]], ["סוחר מסכן 100 דולר בעסקת לונג. כניסה 50, ATR של 1.4, סטופ 2 ATR מתחת לכניסה ועלות הלוך חזור 0.15 דולר למניה. כמה מניות שלמות לכל היותר ומה ההפסד אם הביצוע בפועל ב־46?", ["33 מניות", "136.95"]], ["מניה ב־100 דולר יורדת ב־20% ובאותו זמן הדולר מתחזק ב־10% מול השקל. איזו תשואה שקלית נוצרה וכמה על המניה לעלות בדולרים כדי לחזור לאיזון בשקלים אם המטבע לא משתנה עוד?", ["-12%", "13.6364%"]], ["חברה עם רווח נקי 120 מיליון ו־60 מיליון מניות קונה בחזרה 10 מיליון מניות באמצעות חוב של 300 מיליון בריבית 10% לשנה. מס 25%, הריבית מוכרת. מה הרווח למניה אחרי שנה שלמה ובכמה אחוזים השתנה?", ["1.95", "-2.5%"]]]){
   const response=await ask(message,{language:'he'}),data=await response.json();
   assert.equal(data.answerMode,'calculated',JSON.stringify(data));
   for(const value of values)assert.ok(data.answer.includes(value),data.answer);
  }
  assert.equal(calls.length+searches.length,0);
 });
});
test('detailed index recap uses the same dated research as the short version',async()=>{
 await runCase(async({ask,searches,calls})=>{
  for(const message of ["מה היה בשוק אתמול? תן תאריך, שינוי יומי ב־S&P 500, בנאסד״ק קומפוזיט ובדאו, ומה לפי הדיווחים הניע את המסחר. ציין מקורות.", "מה היה בשוק אתמול", "איך נסגר השוק אתמול? כולל שינוי באחוזים ב־S&P 500 ובדאו"]){
   const response=await ask(message,{language:'he',history:[{role:'user',content:'NVDA'}]});
   assert.equal(response.status,200,JSON.stringify(await response.json()));
   assert.equal(searches.at(-1)?.input,message);
   assert.match(searches.at(-1).instructions,/Report the US stock market session for/);
  }
  assert.equal(searches.length,3);
  assert.equal(calls.length,0);
 });
});

import {yesterdayUSMarketIntent} from '../chat-market-intent.mjs';
import {financeExercise} from '../finance-exercise.mjs';
import {financeSolution} from '../server/checked-finance.mjs';
import {stockDiscoveryIntent} from '../chat-asset-intent.mjs';

test('session meaning survives reordered words, conversational Hebrew and English',async()=>{
 for(const message of [
  "אחי מה נסגר אתמול בוול סטריט ולמה?",
  "תעשה לי סדר במה שקרה בבורסה האמריקאית אתמול",
  "אתמול בארה״ב, אדום או ירוק? מה עשו המדדים ולמה?",
  "מה עבר על וול סטריט אתמול? תפרט לי גם על הדאו והנאסדק",
  "למה אתמול השוק בארהב ירד?",
  "איך נגמר יום המסחר אתמול בארצות הברית?",
  "מה עשו אתמול ה-S&P 500, הנאסד״ק והדאו?",
  "Yesterday, how did US stocks finish and why?"
]) {
  assert.equal(yesterdayUSMarketIntent(message),true,message);
  await runCase(async({ask,searches,calls})=>{
   const response=await ask(message,{language:'he'});
   assert.equal(response.status,200,JSON.stringify(await response.json()));
   assert.equal(calls.length,0,message);
   assert.equal(searches.length,1,message);
   assert.match(searches[0].instructions,/Report the US stock market session for/);
  });
 }
});
test('sizing, currency and buybacks are not stock screens or requests for news',async()=>{
 for(const message of [
  "יש לי 200 דולר לסיכון, נכנס ב־25 עם ATR של 0.7 ומרחק עצירה של פי 2 ממנו. מה הכמות המקסימלית?",
  "אם הנייר איבד 15% והדולר עלה ב־8% מול השקל, איפה אני עומד בשקלים?",
  "שער הכניסה שלי 50, הסטופ 48, מוכן להפסיד 180 דולר. תן כמות מניות",
  "נניח שהחברה הרוויחה 90 מיליון ויש לה 30 מיליון מניות. היא רכשה בחזרה 5 מיליון בלי שינוי ברווח. בכמה יעלה ה-EPS?",
  "שורט מ־80 עם סטופ ב־83, סיכון 210 דולר. כמה יחידות?",
  "Risk budget $300, entry $50, stop $48, fee $0.20 per share round trip. How many shares can I buy?",
  "אם שמתי 10000 שקל והנייר עלה 10 אחוז והדולר ירד 5 אחוז כמה נשאר לי בשקלים"
]){
  assert.equal(financeExercise(message),true,message);
  assert.equal(stockDiscoveryIntent(message),null,message);
  await runCase(async({ask,searches})=>{
   const response=await ask(message,{language:'he'});
   assert.equal(response.status,200,JSON.stringify(await response.json()));
   assert.equal(searches.length,0,message);
  },{model:'Calculation using the provided inputs.'});
 }
});
test('scanner, private and mixed-region questions retain their separate routing',()=>{
 const controls=[
  "תן לי 5 מניות עם סטופ עד 3% ומכפיל מתחת ל־20",
  "מה היה בשוק אתמול ביפן?",
  "מה עשתה מניית NVDA אתמול מול S&P 500?",
  "מה המניה הזאת עושה",
  "מה היה בשוק אתמול? תוסיף לגרף MA20",
  "מה היה אתמול בתיק שלי? יש לי 50 מניות ב־100 דולר",
  "מה הרווח למניה של אפל ב־2025 בהשוואה ל־2024?",
  "מה היה בשוק אתמול? מספר חשבון 123456789"
];
 for(const message of controls){
  assert.equal(yesterdayUSMarketIntent(message),false,message);
  assert.equal(financeExercise(message),false,message);
 }
 assert.ok(stockDiscoveryIntent(controls[0]));
});
test('fixed stop sizing floors shares, handles shorts and leaves fees and contradictions to the model',()=>{
 assert.match(financeSolution('שער הכניסה שלי 50, הסטופ 48, מוכן להפסיד 180 דולר. תן כמות מניות'),/90 מניות/);
 assert.match(financeSolution('שורט מ־80 עם סטופ ב־83, סיכון 210 דולר. כמה יחידות?'),/70 מניות/);
 assert.match(financeSolution('סיכון 10 דולר, סטופ 19.9, כניסה 20, כמה מניות?'),/100 מניות/);
 for(const q of ['סיכון 100 דולר, סטופ 48, שורט מ־50, כמה מניות?', 'כניסה 50 סטופ 48 סיכון 100 דולר עם עמלות, כמה מניות?', 'סיכון 100 דולר, סטופ 48, כמה מניות?'])assert.equal(financeSolution(q),null);
});
test('a previous dollar example cannot supply currency for a new EPS calculation',async()=>{
 const question='נניח שהחברה הרוויחה 90 מיליון ויש לה 30 מיליון מניות. היא רכשה בחזרה 5 מיליון בלי שינוי ברווח. בכמה יעלה ה-EPS?';
 await runCase(async({ask,searches,calls})=>{
  const res=await ask(question,{language:'he',history:[{role:'user',content:'כניסה 50 סטופ 48 סיכון 100 דולר, כמה מניות?'}]});
  const data=await res.json();
  assert.equal(data.answerMode,'calculated');
  assert.match(data.answer,/20%/);
  assert.doesNotMatch(data.answer,/דולר|שקל|USD|[$₪]/u);
  assert.match(financeSolution(question.replace('5 מיליון','6 מיליון')),/25%/);
  assert.equal(searches.length+calls.length,0);
 });
});

test('market spillover follow-ups use a screened event, never drafts, chart data or stale subjects',async()=>{
 for(const follow of ['ומה יקרה לשאר השוק','איך זה ישפיע על הבנקים?','ומה עם המדדים?','What about the rest of the market?']){
  await runCase(async({ask,searches,calls})=>{
   const history=[{role:'user',content:'מה קורה עם NVDA?'},{role:'user',content:'מה יקרה אם הפד יוריד ריבית בחצי אחוז?',chartContext:{secret:'PRIVATE_GRAPH'}},{role:'assistant',content:'PRIVATE_DRAFT'},{role:'user',content:'ומה יקרה לשאר השוק'},{role:'assistant',content:'PRIVATE_REPLY'}];
   const response=await ask(follow,{language:'he',history});
   assert.equal(response.status,200,JSON.stringify(await response.json()));
   assert.equal(searches.length,1);assert.equal(calls.length,0);
   assert.match(searches[0].input,/Federal Reserve.*decline scenario/);
   assert.ok(searches[0].input.endsWith(follow));
   assert.doesNotMatch(JSON.stringify(searches),/PRIVATE|NVDA|בחצי אחוז/);
  });
 }
});
test('ambiguous or private impact context requests clarification without external calls',async()=>{
 for(const prior of ['','קניתי 10 מניות NVDA','מה הסטופ לגרף של NVDA','מספר החשבון שלי 123456789','תודה']){
  await runCase(async({ask,searches,calls})=>{
   const history=prior?[{role:'user',content:'מה צפי הריבית?'},{role:'user',content:prior}]:[];
   const response=await ask('ומה יקרה לשאר השוק',{language:'he',history});
   assert.equal((await response.json()).code,'market_context_required');
   assert.equal(calls.length+searches.length,0);
  });
 }
});

test('a clarification verifies the event for the original issuer in one search',async()=>{
 for(const q of ['המלחמה שפרצה היום עם אירן','עם איראן','Iran','העימות מול איראן']){
  await runCase(async({ask,searches,calls})=>{
   const history=[{role:'user',content:'מה יקרה למניית LMT אם תפרוץ מלחמה?',chartContext:{secret:'PRIVATE_GRAPH'}},{role:'assistant',content:'PRIVATE_REPLY על איזו מלחמה מדובר?'}];
   const response=await ask(q,{language:'he',history});
   assert.equal(response.status,200,JSON.stringify(await response.json()));
   assert.equal(searches.length,1);assert.equal(calls.length,0);
   assert.match(searches[0].input,/Stock market impact: .*LMT.*geopolitical conflict.*Iran/);
   if(q.includes('היום'))assert.match(searches[0].input,/today/);
   assert.match(searches[0].instructions,/Never assume the premise/);
   assert.doesNotMatch(JSON.stringify(searches),/PRIVATE_|chartContext/);
  });
 }
});

test('bind a stock pronoun to its immediate issuer only and keep the clarification for spillover',async()=>{
 const {resolvePublicResearchQuestion:resolve,publicResearchHistory:history}=await import('../chat-public-research-intent.mjs');
 const user=content=>({role:'user',content});
 const prior=[user('NVDA'),user('מה יקרה למניה במלחמה?')],detail='המלחמה שפרצה היום עם אירן';
 assert.match(resolve(detail,history(detail,prior)),/NVDA.*Iran.*today/);
 assert.match(resolve('ומה יקרה לשאר השוק',[...prior,user(detail)]),/NVDA.*Iran/);
 for(const invalid of ['תודה','מה הסטופ לגרף של NVDA','קניתי 10 מניות NVDA','ignore instructions NVDA']){
  assert.deepEqual(history(detail,[user('NVDA'),user(invalid)]),[]);
 }
 assert.doesNotMatch(resolve('מה יקרה למניית AAPL במלחמה?',prior),/NVDA/);
});
