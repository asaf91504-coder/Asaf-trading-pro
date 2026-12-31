import test from 'node:test';
import assert from 'node:assert/strict';
import {semanticResearchCandidate,resolvePublicResearchQuestion} from './chat-public-research-intent.mjs';
import {requestPublicWebFallback} from './server/owner-web-pilot.mjs';
const id='00000000-0000-4000-8000-000000000001';
const env={ASAF_CHAT_OWNER_MEMBER_ID:id,ASAF_ADMIN_MEMBER_IDS:id,ASAF_AI_PROVIDER:'openai',ASAF_OPENAI_ENABLED:'true',OPENAI_API_KEY:'fixture',ASAF_PUBLIC_AUTH_ENABLED:'true',ASAF_EXTERNAL_SERVICES_APPROVED:'true',ASAF_REDIS_REST_URL:'https://example.upstash.io',ASAF_REDIS_REST_TOKEN:'fixture',ASAF_OWNER_OPENAI_WEB_PILOT_APPROVED:'true',ASAF_OWNER_OPENAI_WEB_PILOT_TOTAL:'10',ASAF_MEMBER_OPENAI_WEB_APPROVED:'true',ASAF_MEMBER_OPENAI_WEB_MONTHLY_LIMIT:'10',ASAF_WEEKLY_CREDITS_ENABLED:'true'};
const questions=['Who joined the blue chip benchmark in its most recent reshuffle?','מה היה השינוי האחרון בעלות הכסף ביפן ובאיזה תאריך?','כמה כסף זרם בשבוע האחרון לסלים שעוקבים אחרי הזהב בעולם?'];
for(const question of questions)test(question,async()=>{
 assert.equal(resolvePublicResearchQuestion(question),null);
 assert.ok(semanticResearchCandidate(question));
 for(const member of [{id},{id:'customer'}]){
  const calls=[];
  const options={env,member,question,language:'he',run:async()=>1,fetcher:async(url,{body})=>{
   calls.push(JSON.parse(body));
   return Response.json({status:'completed',output:[{type:'web_search_call',status:'completed'},{type:'message',role:'assistant',content:[{type:'output_text',text:'test',annotations:[{type:'url_citation',start_index:0,end_index:4,url:'https://example.org/report'}]}]}]});
  }};
  assert.equal((await requestPublicWebFallback(options)).status,422);
  assert.equal((await requestPublicWebFallback({...options,semantic:true,run:async()=>0})).status,429);
  assert.equal((await requestPublicWebFallback({...options,semantic:true})).status,200);
  assert.equal(calls.length,1);
  assert.equal(calls[0].input,question);
  assert.equal(calls[0].tool_choice,'required');
 }
});
for(const question of ['ASAF_NEEDS_PUBLIC_WEB','החשבון שלי 12345678','my portfolio is here','תציג גרף של NVDA','secret=xyz','קניתי 10 מניות','https://example.org','איך היה אתמול? a@example.org']){
 test('excluded: '+question,()=>assert.equal(semanticResearchCandidate(question),false));
}
