import {createHash} from 'node:crypto';
import {COMMUNITY_ASSISTANTS,communityAssistant,communitySlot} from '../community-assistants.mjs';
import {command,storageKey,storeConfigured} from './storage.mjs';
import {publicNewsEnabled} from './public-news.mjs';
import {readPublicNews} from './public-news-service.mjs';
export const ASSISTANT_THREAD='assistant-discussion';
export const communityBookKey=env=>storageKey('community:posts',env);
export const assistantEnabledKey=env=>storageKey('community:assistants:enabled',env);
const hash=value=>createHash('sha256').update(value).digest('hex');
export function parseCommunityBook(raw){const value=JSON.parse(raw||'[]');if(value&&typeof value==='object'&&!Array.isArray(value)&&!Object.keys(value).length)return [];if(!Array.isArray(value))throw Error('Community unavailable');return value;}
export function publicAssistantThread(thread,viewer,admin=false){
 const profile=communityAssistant(thread.assistantId);if(thread.kind!==ASSISTANT_THREAD||!profile)return null;
 let source=null;
 try{const url=new URL(thread.source?.url);if(url.protocol==='https:'&&!url.username&&!url.password)source={title:String(thread.source.title||'').slice(0,240),url:url.href,publisher:String(thread.source.publisher||'').slice(0,120),publishedAt:thread.source.publishedAt,receivedAt:thread.source.receivedAt};}catch{}
 return {id:thread.id,assistantId:profile.id,title:String(thread.title||'').slice(0,140),createdAt:thread.createdAt,updatedAt:thread.updatedAt,source,
  automatic:thread.automatic===true,canDelete:admin,reported:!!thread.reports?.[viewer],...(admin?{reportCount:Object.keys(thread.reports||{}).length}:{}),
  messages:(Array.isArray(thread.messages)?thread.messages:[]).slice(-20).flatMap(message=>{
   if(message.role==='assistant'&&communityAssistant(message.assistantId))return [{id:message.id,role:'assistant',assistantId:message.assistantId,text:String(message.text).slice(0,6500),createdAt:message.createdAt,sources:publicAnswerSources(message.sources)}];
   if(message.role==='member'&&typeof message.authorId==='string')return [{id:message.id,role:'member',author:'חבר '+message.authorId.slice(0,6),mine:message.authorId===viewer,text:String(message.text).slice(0,1000),createdAt:message.createdAt}];
   return [];
  })};
}
export function publicAnswerSources(value){return (Array.isArray(value)?value:[]).slice(0,8).flatMap(source=>{try{const url=new URL(source.url);if(url.protocol!=='https:'||url.username||url.password)return [];return [{id:String(source.id||'').slice(0,20),title:String(source.title||source.name||url.hostname).slice(0,240),url:url.href}]}catch{return []}})}
function opening(profile,article,now){
 const source={title:article.title,url:article.url,publisher:article.source,publishedAt:article.publishedAt,receivedAt:article.receivedAt};
 const stamp=new Date(now).toISOString(),id=hash(profile.id+':'+article.url).slice(0,8)+'-'+hash(profile.id+':'+article.url).slice(8,12)+'-4abc-8abc-'+hash(profile.id+':'+article.url).slice(12,24);
 const prompts={maya:'הכותרת המצוטטת מגיעה מפיד החדשות של האתר. מה הייתם רוצים להבין בה: התוכן שפורסם, ההקשר לשוק או מה עדיין צריך לאמת?',itay:'בעקבות הכותרת הזאת, כדאי להפריד בין החדשות לבין האישור בגרף. אילו תנאים הייתם בודקים בגרף יומי — מגמה, MA20/MA150 או מחזור? לא נטענו כאן מחירים או רמות טכניות חדשות.',noa:'גם אחרי כותרת מעניינת צריך לתכנן סיכון. איזה חלק בתוכנית הייתם בודקים קודם: מרחק לסטופ, כמות מניות או יחס סיכוי־סיכון? אפשר לשאול אותי על החישוב או על תיעוד התוכנית ביומן.'};
 return {kind:ASSISTANT_THREAD,id,authorId:'assistant:'+profile.id,assistantId:profile.id,title:profile.name+' · '+profile.role,createdAt:stamp,updatedAt:stamp,automatic:true,source,reports:{},messages:[{id:id+':opening',role:'assistant',assistantId:profile.id,text:prompts[profile.id],createdAt:stamp}]};
}
export const PUBLISH_ASSISTANTS=`-- community-assistant-publish
if redis.call('GET',KEYS[2])=='false' then return 0 end
if redis.call('EXISTS',KEYS[3])==1 then return 0 end
local posts=cjson.decode(redis.call('GET',KEYS[1]) or '[]');local added=0
local latest=0;for _,post in ipairs(posts) do if post.kind=='assistant-discussion' and post.automatic and tonumber(post.at or 0)>latest then latest=tonumber(post.at) end end
if latest>0 and tonumber(ARGV[2])-latest<7200000 then return 0 end
for _,candidate in ipairs(cjson.decode(ARGV[1])) do
 local exists=false;for _,post in ipairs(posts) do if post.id==candidate.id then exists=true end end
 if not exists then table.insert(posts,1,candidate);added=added+1 end
end
local bots=0
for i=#posts,1,-1 do if posts[i].kind=='assistant-discussion' and tonumber(ARGV[2])-tonumber(posts[i].at or ARGV[2])>604800000 then table.remove(posts,i) end end
for i=1,#posts do if posts[i].kind=='assistant-discussion' then bots=bots+1 end end
if bots>12 then for i=#posts,1,-1 do if posts[i].kind=='assistant-discussion' and bots>12 then table.remove(posts,i);bots=bots-1 end end end
while #posts>212 do table.remove(posts) end
redis.call('SET',KEYS[1],cjson.encode(posts));redis.call('SET',KEYS[3],'done','EX',172800);return added`;
export async function refreshCommunityAssistants({env=process.env,run=command,now=Date.now(),readNews=readPublicNews,bootstrap=false}={}){
 if(!storeConfigured(env)||!publicNewsEnabled(env)||!storageKey('_',env).startsWith('asaf:production:')||env.ASAF_COMMUNITY_ASSISTANTS_ENABLED==='false')return {status:'disabled'};
 if(await run(['GET',assistantEnabledKey(env)],{env})==='false')return {status:'paused'};
 const slot=communitySlot(now),existing=parseCommunityBook(await run(['GET',communityBookKey(env)],{env}));
 const first=bootstrap&&!existing.some(post=>post.kind===ASSISTANT_THREAD);
 if(!slot&&!first)return {status:'outside-hours'};
 const receipt=await readNews({env,run,now});
 if(receipt.stale||!Number.isFinite(Date.parse(receipt.updatedAt))||now-Date.parse(receipt.updatedAt)>30*60000||Date.parse(receipt.updatedAt)>now)return {status:'no-fresh-news'};
 const articles=receipt.articles.filter(article=>{const time=Date.parse(article.publishedAt);return Number.isFinite(time)&&time<=now&&now-time<=86400000;});
 if(!articles.length)return {status:'no-fresh-news'};
 const profiles=first?COMMUNITY_ASSISTANTS:[communityAssistant(slot.assistantId)];
 const candidates=profiles.flatMap((profile,index)=>{const article=articles.find(article=>!existing.some(post=>post.kind===ASSISTANT_THREAD&&post.assistantId===profile.id&&post.source?.url===article.url))||null;return article?[{...opening(profile,{...article,receivedAt:receipt.updatedAt},now),at:now}]:[];});
 if(!candidates.length)return {status:'no-new-source'};
 const slotKey=storageKey('community:assistants:slot:'+(first?'bootstrap':slot.id),env);
 const count=await run(['EVAL',PUBLISH_ASSISTANTS,'3',communityBookKey(env),assistantEnabledKey(env),slotKey,JSON.stringify(candidates),String(now)],{env});
 return {status:count>0?'published':'current',count:Math.max(0,Number(count)||0)};
}
// A member can publish an AI reply only once. The session is checked again
// when saving, so account deletion or revocation cannot resurrect public text.
export const CLAIM_ASSISTANT_REPLY=`-- community-assistant-claim
if redis.call('GET',KEYS[3])~=ARGV[2] or redis.call('GET',KEYS[4])~=ARGV[3] then return {-1,''} end
local session=cjson.decode(ARGV[2]);local clock=redis.call('TIME');if session.expires<=tonumber(clock[1])*1000 then return {-1,''} end
local prior=redis.call('GET',KEYS[1]);if prior then
 if prior~=ARGV[1] then return {-3,''} end
 local result=redis.call('GET',KEYS[2]);if result then return {2,result} end;return {0,''}
end
local n=tonumber(redis.call('GET',KEYS[5]) or '0');if n>=10 then return {-2,''} end
redis.call('SET',KEYS[1],ARGV[1]);redis.call('INCR',KEYS[5]);redis.call('EXPIRE',KEYS[5],172800);return {1,''}`;
export const RELEASE_ASSISTANT_QUOTE=`-- community-assistant-release-quote
if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end
redis.call('DEL',KEYS[1]);if tonumber(redis.call('GET',KEYS[2]) or '0')>0 then redis.call('DECR',KEYS[2]) end;return 1`;
export const FINISH_ASSISTANT_REPLY=`-- community-assistant-finish
if redis.call('GET',KEYS[2])~=ARGV[1] then return -3 end
if redis.call('GET',KEYS[4])~=ARGV[2] or redis.call('GET',KEYS[5])~=ARGV[3] then return -1 end
local session=cjson.decode(ARGV[2]);local clock=redis.call('TIME');if session.expires<=tonumber(clock[1])*1000 then return -1 end
local posts=cjson.decode(redis.call('GET',KEYS[1]) or '[]');local next=cjson.decode(ARGV[4]);local found=nil
for _,post in ipairs(posts) do if post.id==next.id then found=post;break end end
if found and (ARGV[6]=='0' or found.kind~='assistant-discussion' or found.assistantId~=next.assistantId) then return -4 end
if ARGV[6]=='1' and (not found or found.kind~='assistant-discussion' or found.assistantId~=next.assistantId) then return -4 end
if not found then found=next;found.messages={};table.insert(posts,1,found) end
for _,message in ipairs(cjson.decode(ARGV[5])) do
 local exists=false;for _,old in ipairs(found.messages) do if old.id==message.id then exists=true end end
 if not exists then table.insert(found.messages,message) end
end
while #found.messages>20 do table.remove(found.messages,1) end
found.updatedAt=next.updatedAt
local bots=0;for _,post in ipairs(posts) do if post.kind=='assistant-discussion' then bots=bots+1 end end
if bots>12 then for i=#posts,1,-1 do if posts[i].kind=='assistant-discussion' and bots>12 then table.remove(posts,i);bots=bots-1 end end end
redis.call('SET',KEYS[1],cjson.encode(posts));redis.call('SET',KEYS[3],ARGV[7],'EX',604800);return 1`;
