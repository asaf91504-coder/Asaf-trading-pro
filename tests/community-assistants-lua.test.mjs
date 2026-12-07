// Runs production scripts in Lua 5.1 with an isolated redis.call adapter.
// Optional Python/Lupa runtime; no socket or remote store is used.
import test from 'node:test';import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {fileURLToPath} from 'node:url';import {randomUUID} from 'node:crypto';
import {createCommunityAssistantHandler} from '../netlify/functions/community-assistants.mjs';
import {createAccountHandler} from '../netlify/functions/account.mjs';
import {refreshCommunityAssistants,communityBookKey,assistantEnabledKey,parseCommunityBook} from '../server/community-assistants.mjs';
import {digest} from '../server/auth-core.mjs';import {storageKey} from '../server/storage.mjs';
const python=process.env.ASAF_TEST_LUA_PYTHON||'python';
const available=spawnSync(python,['-c','import lupa.lua51']).status===0;
test('Lua 5.1: publication races, deduplication, schedule, account deletion and credit consent',{skip:!available},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'asaf-community-')),state=join(dir,'store.json');t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const run=async args=>{const result=spawnSync(python,[fileURLToPath(new URL('./lua-store.py',import.meta.url)),state],{input:JSON.stringify(args),encoding:'utf8',maxBuffer:2000000});assert.equal(result.status,0,result.stderr);const value=JSON.parse(result.stdout);if(value?.error)throw Error(value.error);return value};
 const env={CONTEXT:'production',ASAF_EXTERNAL_SERVICES_APPROVED:'true',ASAF_PUBLIC_AUTH_ENABLED:'true',ASAF_REDIS_REST_URL:'https://fixture.upstash.io',ASAF_REDIS_REST_TOKEN:'fixture'};
 const member='12345678-1234-1234-1234-123456789abc',token='a'.repeat(64),actor=digest(member),sessionKey=storageKey('auth:session:'+digest(token),env),memberKey=storageKey('auth:member:'+member,env);
 const request=(body,route='community-assistants')=>new Request('https://example.test/.netlify/functions/'+route,{method:body?'POST':'GET',headers:{origin:'https://example.test','content-type':'application/json',cookie:'asaf_session='+token},...(body?{body:JSON.stringify(body)}:{})});
 const seed=async()=>{await run(['FLUSHDB']);await run(['SET',sessionKey,JSON.stringify({id:member,version:'v1',expires:Date.now()+600000})]);await run(['SET',memberKey,JSON.stringify({id:member,version:'v1',enabled:true})]);};
 const input=()=>({action:'ask',assistantId:'maya',question:'מהו ניהול סיכון במסחר?',requestId:randomUUID(),language:'he'});
 const book=async()=>parseCommunityBook(await run(['GET',communityBookKey(env)]));
 await t.test('success is labelled AI, public sources are bounded, retries do not charge twice',async()=>{
  await seed();let calls=0,forwarded;const chat=async r=>{calls++;forwarded=await r.json();return Response.json({answer:'תשובה לימודית',source:'none',credits:{charged:4},webSearch:{sources:[{id:1,url:'https://example.test/report',title:'Report',excerpt:'not public'}]}})};
  const handler=createCommunityAssistantHandler({env,run,chat}),body=input();body.requestId=body.requestId.toUpperCase();
  assert.equal((await handler(request({...body,authorId:'forged',role:'member'}))).status,200);
  const posts=await book();assert.equal(posts.length,1);assert.equal(posts[0].createdByAuthorId,actor);assert.equal(posts[0].messages[1].role,'assistant');assert.equal(posts[0].messages[1].sources[0].excerpt,undefined);assert.equal(forwarded.requestId,body.requestId.toLowerCase());assert.match(forwarded.history[0].content,/labelled AI/);
  const replay=await(await handler(request({...body,requestId:body.requestId.toLowerCase()}))).json();assert.equal(replay.credits.charged,0);assert.equal(calls,1);assert.equal((await book())[0].messages.length,2);
  assert.equal((await handler(request({...body,question:'מה זה ATR?'}))).status,409);assert.equal(calls,1);
 });
 await t.test('concurrent same-ID requests run one inference',async()=>{
  await seed();let calls=0,release;const wait=new Promise(resolve=>release=resolve),handler=createCommunityAssistantHandler({env,run,chat:async()=>{calls++;await wait;return Response.json({answer:'תשובה',source:'none'})}}),body=input();
  const first=handler(request(body));for(let i=0;i<100&&!calls;i++)await new Promise(resolve=>setTimeout(resolve,1));assert.equal((await handler(request(body))).status,409);release();assert.equal((await first).status,200);assert.equal(calls,1);assert.equal((await book()).length,1);
 });
 await t.test('credit quote does not consume public daily quota or create messages',async()=>{
  await seed();let calls=0;const handler=createCommunityAssistantHandler({env,run,chat:async()=>++calls===1?Response.json({code:'credit_consent_required',maxCredits:4},{status:428}):Response.json({answer:'answer',source:'none'})}),body=input();
  assert.equal((await handler(request(body))).status,428);assert.equal((await book()).length,0);assert.equal((await handler(request({...body,creditConsent:4}))).status,200);
  const quota=storageKey('community:assistant-quota:'+actor+':'+new Date().toISOString().slice(0,10),env);assert.equal(await run(['GET',quota]),'1');
 });
 await t.test('a new question cannot adopt another discussion ID',async()=>{
  await seed();let calls=0;const handler=createCommunityAssistantHandler({env,run,chat:async()=>{calls++;return Response.json({answer:'answer',source:'none'})}}),body=input();
  await run(['SET',communityBookKey(env),JSON.stringify([{id:body.requestId,authorId:'another-member',title:'Real member setup'}])]);
  assert.equal((await handler(request(body))).status,409);assert.equal(calls,0);assert.equal((await book())[0].messages,undefined);
 });
 await t.test('revoked sessions and deleted parents cannot publish after inference',async()=>{
  for(const deletedParent of [false,true]){await seed();const opening=input();await createCommunityAssistantHandler({env,run,chat:async()=>Response.json({answer:'seed',source:'none'})})(request(opening));
   const handler=createCommunityAssistantHandler({env,run,chat:async()=>{await run(deletedParent?['DEL',communityBookKey(env)]:['DEL',sessionKey]);return Response.json({answer:'must not publish',source:'none'})}});
   const response=await handler(request({...input(),threadId:opening.requestId}));assert.equal(response.status,deletedParent?404:409);assert.equal(JSON.stringify(await book()).includes('must not publish'),false);
  }
 });
 await t.test('schedule bootstrap, duplicate ticks, exact two-hour gap and pause use atomic Lua',async()=>{
  await seed();let now=Date.parse('2026-12-07T08:59Z'),serial=0;const readNews=async()=>({stale:false,updatedAt:new Date(now).toISOString(),articles:[{title:'Market report',url:'https://publisher.test/'+serial,source:'Publisher',publishedAt:new Date(now-60000).toISOString()}]});
  assert.equal((await refreshCommunityAssistants({env,run,now,readNews,bootstrap:true})).count,3);assert.equal((await book()).length,3);
  now+=60000;serial++;assert.equal((await refreshCommunityAssistants({env,run,now,readNews})).count,0);
  now+=7200000;assert.equal((await refreshCommunityAssistants({env,run,now,readNews})).count,1);assert.equal((await refreshCommunityAssistants({env,run,now,readNews})).status,'no-new-source');
  await run(['SET',assistantEnabledKey(env),'false']);now+=7200000;assert.equal((await refreshCommunityAssistants({env,run,now,readNews})).status,'paused');
 });
 await t.test('self deletion removes started threads and nested questions/linked answers',async()=>{
  await seed();const emailHash=digest('member@example.test');await run(['SET',storageKey('auth:index:'+member,env),emailHash]);await run(['SET',storageKey('auth:user:'+emailHash,env),JSON.stringify({id:member,enabled:true,version:'v1'})]);
  const handler=createCommunityAssistantHandler({env,run,chat:async()=>Response.json({answer:'personal answer',source:'none'})});await handler(request(input()));
  const now=Date.parse('2026-12-07T08:00Z');await refreshCommunityAssistants({env,run,now,bootstrap:true,readNews:async()=>({stale:false,updatedAt:new Date(now).toISOString(),articles:[{title:'Market news',url:'https://publisher.test/a',source:'Publisher',publishedAt:new Date(now-60000).toISOString()}]})});
  const automatic=(await book()).find(post=>post.automatic);assert.ok(automatic);await handler(request({...input(),assistantId:automatic.assistantId,threadId:automatic.id}));
  assert.equal((await createAccountHandler({env,run})(request({action:'delete',confirmation:'DELETE'},'account'))).status,200);
  const remaining=await book();assert.equal(remaining.some(post=>post.createdByAuthorId===actor),false);assert.equal(JSON.stringify(remaining).includes(actor),false);assert.equal(JSON.stringify(remaining).includes('personal answer'),false);assert.equal(remaining.length,1);
 });
});
