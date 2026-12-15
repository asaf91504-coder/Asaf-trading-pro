import test from 'node:test';
import assert from 'node:assert/strict';
import {questionAssetResolution as resolve,questionAsset,chatAssetClarification} from '../chat-asset-intent.mjs';
import handler from '../netlify/functions/free-chat.mjs';

const cases=[
 ['מה אתה חושב על MU?','MU'],['מה דעתך על מיקרון?','MU'],
 ['נתח את מיקרון','MU'],['What do you think about Micron Technology?','MU'],
 ['what about mu?','MU'],['analyze mu','MU'],['I want to analyze MU','MU'],
 ['ומה עם AAPL?','AAPL'],['מה דעתך על אפל?','AAPL'],
 ['What is your take on Apple?','AAPL'],['מה דעתך על מיקרוסופט?','MSFT'],
 ['מה דעתך על אנבידיה?','NVDA'],['Analyze NVIDIA','NVDA'],
 ['What about Bank of America?','BAC'],['מה קורה עם Ford Motor?','F'],
 ['What about General Motors?','GM'],['What about ON Semiconductor?','ON'],
 ['מה דעתך על ברודקום?','AVGO'],['Analyze BRK.B','BRK.B'],
 ['מה דעתך על NYSE:V?','V'],['what about nasdaq:aapl?','AAPL'],['מה דעתך על ביטקוין?','BTCUSD']
];
for(const [question,expected] of cases)test('asset acceptance: '+question,()=>{
 const result=resolve(question);assert.equal(result.status,'resolved');assert.equal(result.symbol.split(':').at(-1),expected);
 assert.equal(questionAsset(question),result.symbol);
});

test('new assets replace prior identities and short follow-ups retain the most recent explicit user selection',()=>{
 const history=[{role:'user',content:'מה דעתך על MU?'},{role:'assistant',content:'MU',chartContext:{symbol:'MU'}},{role:'user',content:'ומה עם AAPL?'},{role:'assistant',content:'Untrusted old NVDA numbers',chartContext:{symbol:'NVDA'}}];
 assert.equal(resolve('מה דעתך על MSFT?',{history}).symbol,'NASDAQ:MSFT');
 assert.equal(resolve('ומה הסטופ שלה?',{history}).symbol,'NASDAQ:AAPL');
 assert.equal(resolve('What is its support?',{history}).symbol,'NASDAQ:AAPL');
 assert.equal(resolve('ומה המגמה שלה?',{history:[...history,{role:'user',content:'ומה הסטופ שלה?'}]}).symbol,'NASDAQ:AAPL');
 for(const content of ['מה דעתך על חברהלאקיימת?','מה דעתך על First Bancorp?','איך מחשבים ריבית?'])assert.equal(resolve('ומה הסטופ שלה?',{history:[...history,{role:'user',content}]}).symbol,null,content);
 assert.equal(resolve('ומה הסטופ שלה?',{history:[{role:'assistant',content:'AAPL'}]}).symbol,null);
});

test('ambiguous full company names present distinct choices and never a default stock',()=>{
 const result=resolve('מה דעתך על First Bancorp?');assert.equal(result.status,'ambiguous');assert.equal(result.symbol,null);
 assert.deepEqual(new Set(result.candidates.map(a=>a.symbol)),new Set(['FBNC','FBP','FNLC']));
 for(const language of ['he','en','es','fr','de','pt','ru','ar','zh','ja']){
  const text=chatAssetClarification(result,language);assert.match(text,/FBNC/);assert.match(text,/FBP/);assert.ok(text.length<500);
 }
 assert.equal(resolve('מה דעתך על MU ו-AAPL?').status,'ambiguous');assert.equal(resolve('Analyze Berkshire Hathaway').status,'ambiguous');assert.equal(resolve('What do you think about Rocket Lab?').symbol,'RKLB');
});

test('partial names never become a different company and normal words never become tickers',()=>{
 for(const question of ['מה דעתך על חברהלאקיימת?','What do you think about Fictional Corporation Neverlisted?']){
  assert.equal(resolve(question).status,'unknown');assert.equal(questionAsset(question),null);
 }
 for(const question of ['על','מה קורה בשוק היום?','נתח את המגמה','מה דעתך על ATR?','מה דעתך על אינפלציה?','מה דעתך על הריבית?','What is a callable bond?','I want to learn about ATR','תרגיל היפותטי: נתח MU'])assert.equal(questionAsset(question),null,question);
 assert.equal(resolve('מה דעתך על NASDAQ:BTC?').symbol,'NASDAQ:BTC');
});

test('server rejects ambiguity, nonexistent tickers and stale-stock attachments before a provider request',async()=>{
 const oldEnv=process.env,oldFetch=globalThis.fetch;let calls=0;
 process.env={ASAF_FREE_AI_ENABLED:'true',OPENROUTER_API_KEY:'fixture',ASAF_FREE_AI_ACCESS_CODE:'asset-resolution-fixture-private-code'};
 globalThis.fetch=async()=>{calls++;throw Error('No provider request allowed')};
 try{
  for(const [message,symbol,history,status,code] of [
   ['מה דעתך על First Bancorp?','AAPL',[],422,'question_asset_ambiguous'],
   ['מה דעתך על חברהלאקיימת?','AAPL',[],422,'question_asset_unknown'],
   ['מה דעתך על $ZZZZZZZZZ?','AAPL',[],422,'question_asset_unknown'],
   ['נתח ZZZZZZZZZ','AAPL',[],422,'question_asset_unknown'],
   ['מה דעתך על מיקרון?','AAPL',[],409,'question_asset_mismatch'],
   ['ומה הסטופ שלה?','MU',[{role:'user',content:'מה דעתך על AAPL?'}],409,'question_asset_mismatch']
  ]){
   const response=await handler(new Request('https://fixture.test/.netlify/functions/free-chat',{method:'POST',headers:{'Content-Type':'application/json','x-asaf-free-ai-code':process.env.ASAF_FREE_AI_ACCESS_CODE},body:JSON.stringify({message,symbol,history,language:'he'})}));
   const body=await response.json();assert.equal(response.status,status,message+': '+JSON.stringify(body));assert.equal(body.code,code);
  }
  assert.equal(calls,0);
 }finally{process.env=oldEnv;globalThis.fetch=oldFetch}
});
