import test from 'node:test';
import assert from 'node:assert/strict';
import {COMMUNITY_ASSISTANTS,communityAssistant,communitySlot,assistantQuestion} from '../community-assistants.mjs';
import {publicAssistantThread,publicAnswerSources,refreshCommunityAssistants,ASSISTANT_THREAD} from '../server/community-assistants.mjs';
import {createCommunityAssistantHandler} from '../netlify/functions/community-assistants.mjs';
import {createCommunityHandler} from '../netlify/functions/community.mjs';
const env={CONTEXT:'production',ASAF_EXTERNAL_SERVICES_APPROVED:'true',ASAF_PUBLIC_AUTH_ENABLED:'true',ASAF_REDIS_REST_URL:'https://test.upstash.io',ASAF_REDIS_REST_TOKEN:'fixture',ASAF_AI_PROVIDER:'openai',ASAF_OPENAI_ENABLED:'true',OPENAI_API_KEY:'test-only',ASAF_WEEKLY_CREDITS_ENABLED:'true'};
const user={id:'12345678-1234-1234-1234-123456789abc',sessionRaw:'session',memberRaw:'member'};
const request=(body,origin='https://example.test')=>new Request('https://example.test/.netlify/functions/community-assistants',{method:body?'POST':'GET',headers:{origin,'content-type':'application/json',cookie:'asaf_session='+'a'.repeat(64)},...(body?{body:JSON.stringify(body)}:{})});
const ask={action:'ask',assistantId:'maya',question:'מהו ניהול סיכון במסחר?',requestId:'abcdefab-1234-1234-1234-123456789abc',language:'he',creditConsent:4};
test('three canonical AI profiles and bounded questions',()=>{
 assert.deepEqual(COMMUNITY_ASSISTANTS.map(p=>p.id),['maya','itay','noa']);
 assert.equal(communityAssistant('customer'),null);assert.equal(communityAssistant('__proto__'),null);
 assert.equal(assistantQuestion('  שאלה טובה  '),'שאלה טובה');
 for(const value of [null,'ab','x'.repeat(1001),'שאלה\u202eמסוכנת'])assert.throws(()=>assistantQuestion(value));
});
test('Israel schedule respects night and summer/winter offsets',()=>{
 assert.equal(communitySlot(Date.parse('2026-12-07T06:59Z')),null);
 assert.equal(communitySlot(Date.parse('2026-12-07T07:00Z')).assistantId,'maya');
 assert.equal(communitySlot(Date.parse('2026-12-07T09:00Z')).assistantId,'itay');
 assert.equal(communitySlot(Date.parse('2026-12-07T21:00Z')),null);
 assert.equal(communitySlot(Date.parse('2026-07-07T06:00Z')).assistantId,'maya');
});
test('public assistant projection hides private identities and unsafe source URLs',()=>{
 const thread={kind:ASSISTANT_THREAD,id:ask.requestId,assistantId:'maya',createdByAuthorId:'secret',authorId:'secret',reports:{reporter:true},source:{url:'javascript:alert(1)',title:'bad'},messages:[{id:'a',role:'member',authorId:'private-hash',text:'question'},{id:'b',role:'assistant',assistantId:'maya',replyToAuthorId:'private-hash',source:'none',text:'answer',sources:[{id:1,url:'https://source.test/report',title:'Report',excerpt:'private excerpt'}]},{role:'assistant',assistantId:'forged',text:'fake'}]};
 const result=publicAssistantThread(thread,'private-hash');
 assert.equal(result.messages.length,2);assert.equal(result.messages[0].mine,true);assert.equal(result.source,null);
 for(const value of ['secret','reporter','replyToAuthorId','private excerpt'])assert.equal(JSON.stringify(result).includes(value),false);
 assert.equal(result.messages[1].sources[0].url,'https://source.test/report');
 assert.deepEqual(publicAnswerSources([{url:'http://unsafe.test'},{url:'https://user:password@host.test'}]),[]);
 assert.deepEqual(publicAssistantThread({...thread,messages:{}},'viewer').messages,[]);
 assert.equal(publicAssistantThread({...thread,assistantId:'fake'},'viewer'),null);
});
test('assistant endpoint authenticates, checks origins and admin actions before side effects',async()=>{
 let calls=0;const run=async()=>{calls++;return null};
 const handler=createCommunityAssistantHandler({env,run,authenticate:async()=>user});
 assert.equal((await handler(request(ask,'https://foreign.test'))).status,403);
 assert.equal((await createCommunityAssistantHandler({env,run,authenticate:async()=>null})(request())).status,401);
 assert.equal((await handler(request({action:'publish-update'}))).status,403);
 assert.equal((await handler(request({action:'set-enabled',enabled:false}))).status,403);
 for(const patch of [{assistantId:'person'},{requestId:'bad'},{threadId:'bad'},{question:'x'},{question:'x'.repeat(1001)}])assert.equal((await handler(request({...ask,...patch}))).status,400);
 assert.equal(calls,0);
});
test('GET exposes explicit profiles and maximum credit price, separates AI from real member feed',async()=>{
 const post={id:ask.requestId,kind:ASSISTANT_THREAD,assistantId:'maya',messages:[],reports:{}};
 const run=async args=>args[1].endsWith('community:posts')?JSON.stringify([post]):null;
 const data=await(await createCommunityAssistantHandler({env,run,authenticate:async()=>user})(request())).json();
 assert.equal(data.profiles.length,3);assert.equal(data.creditMaximum,4);assert.equal(data.answersEnabled,true);assert.equal(data.threads.length,1);
 const feed=await(await createCommunityHandler({env,run,authenticate:async()=>user})(request())).json();assert.equal(feed.posts.length,0);
 const ownerEnv={...env,ASAF_CHAT_OWNER_MEMBER_ID:user.id,ASAF_ADMIN_MEMBER_IDS:user.id};
 assert.equal((await(await createCommunityAssistantHandler({env:ownerEnv,run,authenticate:async()=>user})(request())).json()).creditMaximum,0);
});
test('scheduler avoids stale/future news, preview writes, paused publishing and night churn',async()=>{
 const now=Date.parse('2026-12-07T08:00Z');let evals=0;
 const run=async args=>args[0]==='EVAL'?(evals++,1):null;
 const receipt={updatedAt:new Date(now).toISOString(),stale:false,articles:[{title:'Market report',url:'https://source.test/a',source:'Original publisher',publishedAt:new Date(now-60000).toISOString()}]};
 for(const bad of [{stale:true},{updatedAt:new Date(now-31*60000).toISOString()},{updatedAt:new Date(now+1).toISOString()},{articles:[{...receipt.articles[0],publishedAt:new Date(now+1).toISOString()}]},{articles:[{...receipt.articles[0],publishedAt:new Date(now-86400001).toISOString()}]}]){
  assert.equal((await refreshCommunityAssistants({env,run,now,readNews:async()=>({...receipt,...bad})})).status,'no-fresh-news');
 }
 assert.equal((await refreshCommunityAssistants({env:{...env,CONTEXT:'deploy-preview'},run,now})).status,'disabled');
 assert.equal((await refreshCommunityAssistants({env,run:async()=> 'false',now})).status,'paused');
 assert.equal((await refreshCommunityAssistants({env,run,now:Date.parse('2026-12-07T22:00Z')})).status,'outside-hours');assert.equal(evals,0);
 let command;await refreshCommunityAssistants({env,run:async a=>a[0]==='EVAL'?(command=a,1):null,now,readNews:async()=>receipt});
 const candidates=JSON.parse(command[6]);assert.equal(candidates.length,1);assert.equal(candidates[0].messages[0].role,'assistant');assert.equal(candidates[0].source.url,receipt.articles[0].url);
});
test('consent challenge releases public claim, replay never calls model, provider errors never publish',async()=>{
 for(const scenario of ['consent','replay','private','failure']){
  let calls=0,finished=0,released=0;const run=async a=>{if(a[0]==='GET')return '[]';if(a[1].includes('assistant-claim'))return scenario==='replay'?[2,JSON.stringify({status:200,data:{ok:true,credits:{charged:4}}})]:[1,''];if(a[1].includes('release-quote'))released++;if(a[1].includes('assistant-finish'))finished++;return 1};
  const chat=async()=>{calls++;return scenario==='consent'?Response.json({code:'credit_consent_required',maxCredits:4},{status:428}):scenario==='failure'?Response.json({error:'provider unavailable'},{status:502}):Response.json({answer:'answer',source:'Intrinio',credits:{charged:4}})};
  const response=await createCommunityAssistantHandler({env,run,authenticate:async()=>user,chat})(request(ask));
  assert.equal(finished,0);assert.equal(released,scenario==='consent'?1:0);assert.equal(calls,scenario==='replay'?0:1);
  assert.equal(response.status,scenario==='consent'?428:scenario==='replay'?200:scenario==='private'?409:502);
  if(scenario==='replay')assert.equal((await response.json()).credits.charged,0);
 }
});
