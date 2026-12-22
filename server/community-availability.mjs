// Community is temporarily unavailable by product decision. Keep stored posts intact.
export const COMMUNITY_AVAILABLE = false;
export function communityUnavailable(){
 return Response.json({error:'Community is temporarily unavailable.',code:'community_disabled'},{status:403,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
