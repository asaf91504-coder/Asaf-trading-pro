import {currentUser} from '../../server/auth-core.mjs';
import {readChatRequest,validChatRequestId} from '../../server/chat-requests.mjs';

export function createChatRequestStatusHandler({env=process.env,user=currentUser,read=readChatRequest}={}){
 return async request=>{
  const reply=(data,status)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  if(request.method!=='GET')return reply({error:'GET only'},405);
  const url=new URL(request.url),origin=request.headers.get('origin');
  if(origin&&origin!==url.origin)return reply({error:'Origin mismatch'},403);
  if(env.ASAF_PUBLIC_AUTH_ENABLED!=='true')return reply({error:'Authentication required'},401);
  try{
   const member=await user(request,{env});if(!member)return reply({error:'Authentication required'},401);
   const id=url.searchParams.get('id');if(!validChatRequestId(id))return reply({error:'Invalid request ID'},400);
   return await read(member.id,id,{env,language:url.searchParams.get('language')||'he'})||reply({code:'chat_request_not_found',request:{id,state:'not_found'}},404);
  }catch{return reply({code:'chat_request_status_unavailable',error:'Request status unavailable'},503)}
 };
}
export default request=>createChatRequestStatusHandler()(request);
