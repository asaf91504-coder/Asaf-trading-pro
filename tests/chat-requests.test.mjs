import test from 'node:test';
import assert from 'node:assert/strict';
import {createConnection} from 'node:net';
import {randomUUID} from 'node:crypto';
import chat from '../netlify/functions/free-chat.mjs';
import statusHandler from '../netlify/functions/chat-request.mjs';
import {claimChatRequest,readChatRequest,finishChatRequest} from '../server/chat-requests.mjs';
import {billingIdentity,saveBilling} from '../server/billing.mjs';
import {creditStatus,reserveCredits} from '../server/credits.mjs';
import {fixture,seed,request,env as authEnv} from './identity-fixture.mjs';

// Run the same scenarios against a dedicated real Redis when provided. The
// regular offline suite needs no server or external provider credentials.
const redisSocket=process.env.ASAF_TEST_REDIS_SOCKET;
let clock=Date.now();
function redisCommand(args){return new Promise((resolve,reject)=>{
 const socket=createConnection(redisSocket);let buffer=Buffer.alloc(0);
 function parse(offset=0){
  const end=buffer.indexOf('\r\n',offset);if(end<0)return;
  const kind=String.fromCharCode(buffer[offset]),value=buffer.toString('utf8',offset+1,end),next=end+2;
  if(kind==='-')throw Error(value);if(kind==='+')return [value,next];if(kind===':')return [Number(value),next];
  if(kind==='$'){const size=Number(value);if(size===-1)return [null,next];if(buffer.length<next+size+2)return;return [buffer.toString('utf8',next,next+size),next+size+2]}
  if(kind==='*'){const size=Number(value);if(size===-1)return [null,next];const items=[];let cursor=next;for(let i=0;i<size;i++){const part=parse(cursor);if(!part)return;items.push(part[0]);cursor=part[1]}return [items,cursor]}
  throw Error('Invalid Redis response');
 }
 socket.on('connect',()=>socket.write(Buffer.concat([Buffer.from('*'+args.length+'\r\n'),...args.map(arg=>{const bytes=Buffer.from(String(arg));return Buffer.concat([Buffer.from('$'+bytes.length+'\r\n'),bytes,Buffer.from('\r\n')])})])));
 socket.on('data',chunk=>{buffer=Buffer.concat([buffer,chunk]);try{const result=parse();if(result){socket.end();resolve(result[0])}}catch(error){socket.destroy();reject(error)}});socket.on('error',reject);
})}
async function scenario(fn){
 const oldNow=Date.now;clock+=61000;Date.now=()=>clock;
 const oldEnv=process.env,oldFetch=globalThis.fetch,f=fixture(),users=[seed(f),seed(f,'second@example.test','22345678-1234-1234-1234-123456789abc','e'.repeat(64))];
 const env={...authEnv,ASAF_WEEKLY_CREDITS_ENABLED:'true',ASAF_AI_PROVIDER:'openai',ASAF_OPENAI_ENABLED:'true',OPENAI_API_KEY:'offline-test-only'};
 process.env=env;
 const run=async a=>{
  if(redisSocket)return redisCommand(a);
  if(a[0]==='EVAL'){
   const n=Number(a[2]),k=a.slice(3,3+n),v=a.slice(3+n),script=a[1];
   if(script.includes('trial-total-migration')){if(!f.db.has(k[0]))f.db.set(k[0],'0');return 1}
   if(script.includes('weekly-credit-reserve')){const used=Number(f.db.get(k[0])||0);if(f.db.has(k[1]))return used;if(used+Number(v[0])>Number(v[1]))return -1;f.db.set(k[0],String(used+Number(v[0])));f.db.set(k[1],v[0]);return used+Number(v[0])}
   if(script.includes('gifted-credit-reserve')){const base=Number(f.db.get(k[0])||0),used=Number(f.db.get(k[2])||0),cost=Number(v[0]);if(f.db.has(k[1]))return [base,used];if(used+cost>Number(v[2]))return -1;f.db.set(k[2],String(used+cost));f.db.set(k[1],String(cost));return [base,used+cost]}
   if(script.includes('gifted-credit-refund')){const gift=Number(f.db.get(k[1])||0);if(!gift)return 0;f.db.delete(k[1]);f.db.set(k[2],String(Number(f.db.get(k[2])||0)-gift));return 1}
   if(script.includes('weekly-credit-refund')){const cost=f.db.get(k[1]);if(!cost)return 0;f.db.delete(k[1]);f.db.set(k[0],String(Number(f.db.get(k[0]))-Number(cost)));return 1}
  }
  return f.run(a);
 };
 if(redisSocket){await run(['FLUSHDB']);for(const [k,v] of f.db)await run(['SET',k,v]);}
 const options={env,run},now=Date.now(),identities=[];
 for(const user of users){const id=await billingIdentity(user.record.id,options);identities.push(id);await saveBilling(id,{trialStartedAt:now-1000,trialEndsAt:now-1000+7*86400000,trialTotalCredits:50},options);}
 let models=0,reserves=0,refunds=0,hook=async(a,next)=>next(a),model=async()=>Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'A moving average smooths price fluctuations.'}]}]});
 globalThis.fetch=async(url,init)=>{
  if(url==='https://test.upstash.io'){
   const a=JSON.parse(init.body);if(a[0]==='EVAL'&&a[1].includes('weekly-credit-reserve'))reserves++;if(a[0]==='EVAL'&&a[1].includes('weekly-credit-refund'))refunds++;
   return Response.json({result:await hook(a,run)});
  }
  assert.equal(url,'https://api.openai.com/v1/responses');models++;return model(init);
 };
 const body={requestId:randomUUID(),message:'Explain MA20',language:'en',creditConsent:4};
 const send=(payload=body,user=users[0])=>chat(request('free-chat',payload,user.cookie));
 const check=(id=body.requestId,user=users[0])=>statusHandler(request('chat-request?id='+id+'&language=en',null,user.cookie));
 const balance=(user=users[0])=>creditStatus(user.record.id,options);
 try{await fn({body,send,check,balance,run,options,users,identities,setHook:v=>hook=v,setModel:v=>model=v,counts:()=>({models,reserves,refunds})})}finally{process.env=oldEnv;globalThis.fetch=oldFetch;Date.now=oldNow}
}

test('ten concurrent deliveries produce one model call and one debit, then replay the completed answer',async()=>scenario(async s=>{
 let release;const blocked=new Promise(resolve=>release=resolve);
 s.setModel(async()=>{await blocked;return Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'One saved answer.'}]}]})});
 const pending=Array.from({length:10},()=>s.send());
 for(let i=0;i<50&&s.counts().models===0;i++)await new Promise(resolve=>setImmediate(resolve));
 assert.equal(s.counts().models,1);assert.equal((await s.balance()).remaining,46);
 release();const responses=await Promise.all(pending);assert.equal(responses.filter(r=>r.status===200).length,1);assert.equal(responses.filter(r=>r.status===409).length,9);
 const repeated=await s.send(),data=await repeated.json();assert.equal(repeated.status,200);assert.equal(data.answer,'One saved answer.');assert.equal(data.request.replayed,true);assert.equal(data.credits.charged,0);assert.equal(data.credits.originalCharged,4);
 assert.deepEqual(s.counts(),{models:1,reserves:1,refunds:0});assert.equal((await s.balance()).remaining,46);
}));
test('lost HTTP response is recovered read-only, including after entitlement expiry and AI disablement',async()=>scenario(async s=>{
 assert.equal((await s.send()).status,200);
 await saveBilling(s.identities[0],{trialStartedAt:0,trialEndsAt:7*86400000},s.options);process.env.ASAF_OPENAI_ENABLED='false';
 const recovered=await s.check();assert.equal(recovered.status,200);assert.equal((await recovered.json()).credits.charged,0);
 assert.equal((await s.send()).status,200);assert.deepEqual(s.counts(),{models:1,reserves:1,refunds:0});
}));
test('a request ID cannot be reused with a different question, chart, or response language',async()=>scenario(async s=>{
 await s.send();for(const patch of [{message:'Explain ATR'},{symbol:'TSLA'},{language:'fr'}]){const response=await s.send({...s.body,...patch});assert.equal(response.status,409);assert.equal((await response.json()).code,'chat_request_conflict')}
 assert.equal(s.counts().models,1);assert.equal(s.counts().reserves,1);
}));
test('IDs and status checks are scoped to the authenticated account',async()=>scenario(async s=>{
 await s.send();assert.equal((await s.check(s.body.requestId,s.users[1])).status,404);assert.equal((await s.check(s.body.requestId,{cookie:''})).status,401);
 assert.equal((await s.send(s.body,s.users[1])).status,200);assert.equal(s.counts().models,2);assert.equal((await s.balance(s.users[1])).remaining,46);
}));
test('missing or invalid IDs and unconfirmed credit quotes never debit or invoke a model',async()=>scenario(async s=>{
 for(const requestId of [undefined,'not-a-request-id']){const req=new Request('https://example.test/.netlify/functions/free-chat',{method:'POST',headers:{origin:'https://example.test','content-type':'application/json',cookie:s.users[0].cookie},body:JSON.stringify({...s.body,requestId})});assert.equal((await chat(req)).status,400)}
 const quote=await s.send({...s.body,creditConsent:undefined});assert.equal(quote.status,428);assert.equal((await s.check()).status,404);assert.deepEqual(s.counts(),{models:0,reserves:0,refunds:0});
}));
test('a failed model call refunds once and replays its failure without another model attempt',async()=>scenario(async s=>{
 s.setModel(async()=>Response.json({error:{code:'rate_limit_exceeded'}},{status:429}));
 assert.equal((await s.send()).status,429);assert.equal((await s.balance()).remaining,50);
 const again=await s.send();assert.equal(again.status,429);assert.equal((await again.json()).request.state,'failed');assert.equal((await s.check()).status,429);
 assert.deepEqual(s.counts(),{models:1,reserves:1,refunds:1});
}));
for(const committed of [false,true])test(`lost result storage acknowledgement (${committed?'after':'before'} commit) never repeats inference or refunds success`,async()=>scenario(async s=>{
 s.setHook(async(a,next)=>{if(a[0]==='EVAL'&&a[1].includes('chat-request-finish')){if(committed)await next(a);throw Error('lost storage acknowledgement')}return next(a)});
 const first=await s.send();assert.equal(first.status,committed?200:409);
 const next=await s.send();assert.equal(next.status,committed?200:409);assert.equal((await s.balance()).remaining,46);assert.deepEqual(s.counts(),{models:1,reserves:1,refunds:0});
}));
test('an uncertain credit reservation remains blocked even if its debit committed',async()=>scenario(async s=>{
 s.setHook(async(a,next)=>{const result=await next(a);if(a[0]==='EVAL'&&a[1].includes('weekly-credit-reserve'))throw Error('lost debit acknowledgement');return result});
 assert.equal((await s.send()).status,409);assert.equal((await s.send()).status,409);assert.equal((await s.balance()).remaining,46);assert.deepEqual(s.counts(),{models:0,reserves:1,refunds:0});
}));
test('an interrupted worker is never taken over, even after processing becomes uncertain',async()=>scenario(async s=>{
 const claim=await claimChatRequest(s.users[0].record.id,s.body,{...s.options,now:Date.now()-86400000});assert.ok(claim.keys);
 const response=await s.send();assert.equal(response.status,409);assert.equal((await response.json()).code,'chat_request_unknown');assert.deepEqual(s.counts(),{models:0,reserves:0,refunds:0});
}));
test('expired answer caches retain a permanent no-repeat marker',async()=>scenario(async s=>{
 const claim=await claimChatRequest(s.users[0].record.id,s.body,s.options);
 await finishChatRequest(claim,Response.json({answer:'Saved',credits:{charged:4}}),s.options);await s.run(['DEL',claim.keys[1]]);
 const response=await s.send();assert.equal(response.status,410);assert.equal((await response.json()).request.charged,4);assert.deepEqual(s.counts(),{models:0,reserves:0,refunds:0});
}));
test('credit reservations themselves are idempotent for the same request ID',async()=>scenario(async s=>{
 const opts={...s.options,requestId:s.body.requestId};const a=await reserveCredits(s.users[0].record.id,.08,opts),b=await reserveCredits(s.users[0].record.id,.08,opts);
 assert.equal(a.remaining,46);assert.equal(b.remaining,46);assert.equal((await s.balance()).remaining,46);await b.refund();await a.refund();assert.equal((await s.balance()).remaining,50);
}));

test('gift-only chat charges once on replay, refunds failures, and drops chart and history context',async()=>scenario(async s=>{
 Object.assign(s.options.env,{ASAF_BILLING_ENABLED:'true',PAYPAL_ENVIRONMENT:'sandbox',PAYPAL_CLIENT_ID:'test',PAYPAL_CLIENT_SECRET:'test',PAYPAL_WEBHOOK_ID:'test',PAYPAL_PLAN_STARTER_ID:'P-STARTER',PAYPAL_PLAN_PLUS_ID:'P-PLUS',PAYPAL_PLAN_PRO_ID:'P-PRO',PAYPAL_PLAN_PREMIUM_ID:'P-PREMIUM'});
 const expired={trialStartedAt:0,trialEndsAt:7*86400000,trialTotalCredits:50,bonusCredits:8};
 await saveBilling(s.identities[0],expired,s.options);
 assert.equal((await s.send()).status,402);
 await saveBilling(s.identities[0],{...expired,giftChatEnabled:true},s.options);
 s.setModel(async init=>{
  assert.doesNotMatch(init.body,/fixture-disallowed-history|fixture-disallowed-symbol/);
  return Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'A moving average smooths price fluctuations.'}]}]});
 });
 const payload={...s.body,source:'Twelve Data',useServerMarket:true,symbol:'fixture-disallowed-symbol',history:[{role:'user',content:'fixture-disallowed-history'}]};
 const success=await s.send(payload);assert.equal(success.status,200);assert.equal((await success.json()).credits.charged,4);
 const replay=await s.send(payload);assert.equal(replay.status,200);assert.equal((await replay.json()).credits.charged,0);
 assert.equal(s.counts().models,1);assert.equal((await s.balance()).remaining,4);
 s.setModel(async()=>Response.json({error:{code:'rate_limit_exceeded'}},{status:429}));
 const fail={...s.body,requestId:randomUUID()};
 assert.equal((await s.send(fail)).status,429);assert.equal((await s.send(fail)).status,429);
 assert.equal(s.counts().models,2);assert.equal((await s.balance()).remaining,4);
}));
