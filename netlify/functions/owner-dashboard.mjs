import {currentUser,publicAuthConfigured} from '../../server/auth-core.mjs';
import {isChatOwner} from '../../server/owner-chat.mjs';
import {command} from '../../server/storage.mjs';
import {ownerDashboard} from '../../server/owner-dashboard.mjs';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export function createOwnerDashboardHandler({env=process.env,run=command,now=()=>Date.now()}={}){
 return async request=>{
  if(request.method!=='GET')return reply({error:'Method not allowed'},405);
  if(!publicAuthConfigured(env))return reply({error:'Unavailable'},503);
  try{
   const user=await currentUser(request,{env,run});
   if(!user)return reply({error:'Authentication required'},401);
   if(!isChatOwner(user,env))return reply({error:'Owner required'},403);
   const data=await ownerDashboard({env,run,now:now()});
   const current=await currentUser(request,{env,run});
   if(!current||!isChatOwner(current,env)||current.id!==user.id)return reply({error:'Authentication required'},401);
   return reply(data);
  }catch{return reply({error:'Dashboard unavailable'},503)}
 };
}
export default request=>createOwnerDashboardHandler()(request);
