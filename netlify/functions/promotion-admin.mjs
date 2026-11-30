import {randomUUID} from 'node:crypto';
import {currentUser,cookieToken,digest} from '../../server/auth-core.mjs';
import {isChatOwner} from '../../server/owner-chat.mjs';
import {command,storageKey} from '../../server/storage.mjs';
import {PLANS,planEnv,creditCheckoutReady,usdCents} from '../../server/plans.mjs';
import {billingReady,withBillingLock} from '../../server/billing.mjs';
import {createPayPal,validatePlan,validatePromotionPlan} from '../../server/paypal.mjs';
import {promotionKey} from '../../server/promotions.mjs';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
// Compare the authenticated session and the catalog at each write, including
// after external requests. An expired or revoked owner cannot publish a code.
const SAVE=`-- owner-promotion-save
for i=1,3 do if (redis.call('GET',KEYS[i]) or '')~=ARGV[i] then return 0 end end
local clock=redis.call('TIME');if cjson.decode(ARGV[1]).expires<=tonumber(clock[1])*1000+tonumber(clock[2])/1000 then return 0 end
redis.call('SET',KEYS[3],ARGV[4]);return 1`;
const publicEntry=p=>({code:p.code,planId:p.planId,discountPercent:p.discountPercent,monthlyPrice:p.monthlyPrice,startsAt:p.startsAt,expiresAt:p.expiresAt,enabled:p.enabled===true,synced:p.state==='ready',duration:p.duration,regularPrice:p.regularPrice,recurring:false});
export function createPromotionAdminHandler({env=process.env,run=command,now=()=>Date.now(),api=createPayPal({env})}={}){return async request=>{
 if(request.method!=='POST')return reply({error:'Method not allowed'},405);
 if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Origin mismatch'},403);
 try{
  const actor=await currentUser(request,{env,run,includeRecords:true});
  if(!actor)return reply({error:'יש להיכנס לחשבון.'},401);
  if(!isChatOwner(actor,env))return reply({error:'נדרשת הרשאת בעלים.'},403);
  if(!(request.headers.get('content-type')||'').includes('application/json'))return reply({error:'JSON only'},415);
  const raw=await request.text();if(raw.length>2048)return reply({error:'Request too large'},413);
  let body;try{body=JSON.parse(raw)}catch{return reply({error:'Invalid JSON'},400)}
  if(!['list','create','toggle'].includes(body?.action))return reply({error:'Invalid action'},400);
  return await withBillingLock('promotions',async()=>{
   let saved=await run(['GET',promotionKey(env)],{env})||'',entries=JSON.parse(saved||'[]');
   if(!Array.isArray(entries)||entries.length>100)throw Error('Invalid catalog');
   const summary=()=>reply({promotions:entries.map(publicEntry),ready:billingReady(env)&&creditCheckoutReady(env)});
   if(body.action==='list')return summary();
   if(typeof body.code!=='string'||!/^[-A-Za-z0-9_]{1,64}$/.test(body.code.trim())||!Object.hasOwn(PLANS,body.planId))return reply({error:'יש להזין קוד באנגלית ומסלול תקין.'},400);
   const code=body.code.trim().toUpperCase(),planId=body.planId;
   let entry=entries.find(p=>p.code===code&&p.planId===planId);
   const persist=async()=>{
    const updated=JSON.stringify(entries),ok=await run(['EVAL',SAVE,'3',storageKey('auth:session:'+digest(cookieToken(request)),env),storageKey('auth:member:'+actor.id,env),promotionKey(env),actor.sessionRaw,actor.memberRaw,saved,updated],{env});
    if(ok!==1)throw Error('Owner session or catalog changed');saved=updated;
   };
   if(body.action==='toggle'){
    if(!entry)return reply({error:'הקוד לא נמצא.'},404);
    if(typeof body.enabled!=='boolean')return reply({error:'Invalid status'},400);
    if(body.enabled){
     if(entry.state!=='ready'||Date.parse(entry.expiresAt)<=now())return reply({error:'יש להשלים סנכרון ולוודא שהקוד בתוקף.'},409);
     validatePromotionPlan(await api('/v1/billing/plans/'+entry.paypalPlanId),entry.paypalPlanId,entry);
    }
    entry.enabled=body.enabled;entry.updatedAt=now();await persist();return summary();
   }
   if(!billingReady(env)||!creditCheckoutReady(env))return reply({error:'יש להשלים את חיבור התשלום לפני יצירת הנחות.'},503);
   const percent=body.discountPercent,starts=Date.parse(body.startsAt),expires=Date.parse(body.expiresAt);
   if(!Number.isInteger(percent)||percent<1||percent>99||!Number.isFinite(starts)||!Number.isFinite(expires)||starts>=expires||expires<=now()||expires>now()+366*86400000)return reply({error:'יש לבחור הנחה של 1–99% ותוקף עתידי של עד שנה.'},400);
   const monthlyPrice=Math.round(usdCents(PLANS[planId].price)*(100-percent)/100)/100;
   if(entry){
    if(entry.duration!=='first_month'||entry.discountPercent!==percent||Date.parse(entry.startsAt)!==starts||Date.parse(entry.expiresAt)!==expires||entry.monthlyPrice!==monthlyPrice)return reply({error:'הקוד כבר קיים בתנאים אחרים. להנחה אחרת יש ליצור קוד חדש.'},409);
    if(entry.state==='ready')return summary();
    if(now()-entry.createdAt>70*3600000&&!entry.paypalPlanId)return reply({error:'הסנכרון הקודם לא הושלם. יש לפנות לתמיכה לפני ניסיון נוסף.'},409);
   }else{
    if(entries.length>=100)return reply({error:'ניתן לשמור עד 100 קודים ומסלולים.'},409);
    const legacy=JSON.parse(env.ASAF_PROMOTIONS_JSON||'[]');
    if(legacy.some(p=>p.code===code&&p.planId===planId))return reply({error:'הקוד קיים בהגדרות הקודמות. בחר קוד חדש.'},409);
    entry={code,planId,duration:'first_month',regularPrice:PLANS[planId].price,discountPercent:percent,monthlyPrice,startsAt:new Date(starts).toISOString(),expiresAt:new Date(expires).toISOString(),enabled:false,state:'syncing',requestId:randomUUID(),createdAt:now(),actorId:actor.id};
    entries.push(entry);await persist();
   }
   const baseId=env[planEnv(planId,2)],base=await api('/v1/billing/plans/'+baseId);
   validatePlan(base,baseId,PLANS[planId].price);
   if(!/^PROD-[A-Z0-9]+$/.test(base.product_id||''))throw Error('Missing PayPal product');
   if(!entry.paypalPlanId){
    const result=await api('/v1/billing/plans',{method:'POST',requestId:entry.requestId,body:{product_id:base.product_id,name:`ASAF Pro ${planId} ${code} ${percent}%`,status:'ACTIVE',description:`${percent}% off first month only; then USD ${PLANS[planId].price}/month`,billing_cycles:[{frequency:{interval_unit:'MONTH',interval_count:1},tenure_type:'TRIAL',sequence:1,total_cycles:1,pricing_scheme:{fixed_price:{value:monthlyPrice.toFixed(2),currency_code:'USD'}}},{frequency:{interval_unit:'MONTH',interval_count:1},tenure_type:'REGULAR',sequence:2,total_cycles:0,pricing_scheme:{fixed_price:{value:PLANS[planId].price.toFixed(2),currency_code:'USD'}}}],payment_preferences:{auto_bill_outstanding:false,setup_fee:{value:'0.00',currency_code:'USD'},setup_fee_failure_action:'CANCEL',payment_failure_threshold:1}}});
    if(!/^P-[A-Z0-9]+$/.test(result.id||'')||Object.keys(PLANS).some(id=>[env[planEnv(id)],env[planEnv(id,2)]].includes(result.id))||result.id===env.PAYPAL_PLAN_ID)throw Error('Invalid discount plan');
    entry.paypalPlanId=result.id;await persist();
   }
   const verified=await api('/v1/billing/plans/'+entry.paypalPlanId);
   validatePromotionPlan(verified,entry.paypalPlanId,entry);
   if(verified.product_id!==base.product_id)throw Error('Unexpected PayPal product');
   entry.enabled=true;entry.state='ready';entry.updatedAt=now();await persist();return summary();
  },{env,run});
 }catch{return reply({error:'הסנכרון לא הושלם. הקוד לא הופעל. נסה שוב עם אותם פרטים כדי להמשיך את אותה בקשה.'},503)}
};}
export default request=>createPromotionAdminHandler()(request);
