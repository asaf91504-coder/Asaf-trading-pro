import test from 'node:test';
import assert from 'node:assert/strict';
import {createPromotionAdminHandler} from '../netlify/functions/promotion-admin.mjs';
import {createBillingHandler} from '../netlify/functions/billing.mjs';
import {promotionKey,resolveStoredPromotion} from '../server/promotions.mjs';
import {billingIdentity,readBilling,syncSubscription,nextMonth,entitlement} from '../server/billing.mjs';
import {PLANS,planEnv,consentFor} from '../server/plans.mjs';
import {fixture,seed,env as authEnv,request,prefix} from './identity-fixture.mjs';
const now=Date.parse('2026-11-30T14:00:00Z');
const ownerId='12345678-1234-1234-1234-123456789abc';
const env={...authEnv,ASAF_CHAT_OWNER_MEMBER_ID:ownerId,ASAF_ADMIN_MEMBER_IDS:ownerId,ASAF_PUBLIC_PAID_LAUNCH:'true',ASAF_WEEKLY_CREDITS_ENABLED:'true',ASAF_WEEKLY_PRICE_V2_CHECKOUT:'true',ASAF_BILLING_ENABLED:'true',PAYPAL_ENVIRONMENT:'sandbox',PAYPAL_CLIENT_ID:'mock',PAYPAL_CLIENT_SECRET:'mock',PAYPAL_WEBHOOK_ID:'mock',...Object.fromEntries(Object.keys(PLANS).flatMap(id=>[[planEnv(id),'P-OLD'+id.toUpperCase()],[planEnv(id,2),'P-V2'+id.toUpperCase()]]))};
const input={action:'create',code:'asaf10',planId:'starter',discountPercent:10,startsAt:new Date(now-60000).toISOString(),expiresAt:new Date(now+30*86400000).toISOString()};
function plan(id,price){return {id,product_id:'PROD-TESTPRODUCT1234567',status:'ACTIVE',payment_preferences:{auto_bill_outstanding:false,payment_failure_threshold:1},billing_cycles:[{tenure_type:'REGULAR',frequency:{interval_unit:'MONTH',interval_count:1},total_cycles:0,pricing_scheme:{fixed_price:{value:String(price),currency_code:'USD'}}}]};}
function setup(){
 const f=fixture(),owner=seed(f),customer=seed(f,'customer@example.test','22345678-1234-1234-1234-123456789abc','e'.repeat(64)),calls=[],plans=new Map(),requests=new Map();
 const controls={loseCreate:false,badPrice:false,revoke:false,offline:false};
 const run=async a=>{
  if(controls.offline)throw Error('offline');
  if(a[0]==='EVAL'&&a[1].includes('owner-promotion-save')){
   const keys=a.slice(3,6),args=a.slice(6);if(keys.some((k,i)=>(f.db.get(k)||'')!==args[i])||JSON.parse(args[0]).expires<=Date.now())return 0;f.db.set(keys[2],args[3]);return 1;
  }return f.run(a);
 };
 const api=async(path,opt)=>{
  calls.push({path,opt});
  if(path==='/v1/billing/plans'&&opt?.method==='POST'){
   const id=requests.get(opt.requestId)||'P-DISCOUNT'+(requests.size+1);requests.set(opt.requestId,id);plans.set(id,{id,status:opt.body.status,...opt.body});
   if(controls.loseCreate){controls.loseCreate=false;throw Error('Response lost');}return plans.get(id);
  }
  if(path.startsWith('/v1/billing/plans/')){
   const id=path.split('/').at(-1),key=Object.keys(PLANS).find(key=>env[planEnv(key,2)]===id);if(key)return plan(id,PLANS[key].price);
   if(controls.revoke)f.db.delete(prefix+'auth:member:'+ownerId);
   const result=structuredClone(plans.get(id));if(controls.badPrice)result.billing_cycles[0].pricing_scheme.fixed_price.value='22';return result;
  }
  if(path==='/v1/billing/subscriptions'&&opt?.method==='POST')return {id:'I-PROMOTEST',status:'APPROVAL_PENDING',links:[{rel:'approve',href:'https://www.sandbox.paypal.com/checkout'}]};
  if(path.includes('/transactions?'))return {transactions:[{id:'SALE',status:'COMPLETED',time:new Date(now).toISOString(),amount_with_breakdown:{gross_amount:{value:'19.80',currency_code:'USD'}}}],total_pages:1};
  const identity=await billingIdentity(customer.record.id,{env,run});return {id:'I-PROMOTEST',custom_id:identity,start_time:new Date(now).toISOString(),plan_id:'P-DISCOUNT1',status:'ACTIVE',billing_info:{next_billing_time:new Date(nextMonth(now)).toISOString()}};
 };
 const handler=createPromotionAdminHandler({env,run,now:()=>now,api}),call=(body=input,cookie=owner.cookie)=>handler(request('promotion-admin',body,cookie));
 return {f,owner,customer,run,api,calls,controls,call,requests,entries:()=>JSON.parse(f.db.get(promotionKey(env))||'[]')};
}
test('only the authenticated owner can manage codes, with same-origin JSON requests',async()=>{
 const s=setup();assert.equal((await s.call(input,'')).status,401);assert.equal((await s.call(input,s.customer.cookie)).status,403);
 const handler=createPromotionAdminHandler({env,run:s.run,api:s.api});
 assert.equal((await handler(new Request('https://example.test/.netlify/functions/promotion-admin',{method:'POST',headers:{origin:'https://other.test',cookie:s.owner.cookie}}))).status,403);
 assert.equal((await handler(new Request('https://example.test/.netlify/functions/promotion-admin',{method:'GET'}))).status,405);
 assert.equal(s.calls.length,0);assert.equal(s.entries().length,0);
});
test('10% codes create verified independent PayPal plans at cent-exact prices for all tiers',async()=>{
 const s=setup();
 for(const [planId,price] of Object.entries({starter:19.8,plus:27,pro:41.4,premium:130.5})){
  const response=await s.call({...input,planId,monthlyPrice:0.01,paypalPlanId:'P-SPOOFED'});assert.equal(response.status,200);const data=await response.json(),p=data.promotions.find(p=>p.planId===planId);
  assert.equal(p.monthlyPrice,price);assert.equal(p.enabled,true);assert.equal(p.synced,true);assert.equal(p.paypalPlanId,undefined);
 }
 assert.equal(s.requests.size,4);assert.equal(s.calls.filter(c=>c.opt?.method==='POST').length,4);
 const post=s.calls.find(c=>c.opt?.method==='POST');assert.equal(post.opt.body.billing_cycles[0].pricing_scheme.fixed_price.value,'19.80');assert.equal(post.opt.body.billing_cycles[0].tenure_type,'TRIAL');
 const before=s.calls.length;assert.equal((await s.call()).status,200);assert.equal(s.calls.length,before);
 assert.equal((await s.call({...input,discountPercent:20})).status,409);
 for(const patch of [{discountPercent:0},{discountPercent:100},{discountPercent:1.5},{code:'<script>'},{planId:'bad'},{expiresAt:new Date(now).toISOString()},{startsAt:'invalid'}])assert.equal((await s.call({...input,...patch})).status,400);
});
test('lost PayPal response retries the durable request ID, leaving the code disabled until verification',async()=>{
 const s=setup();s.controls.loseCreate=true;assert.equal((await s.call()).status,503);assert.equal(s.entries()[0].enabled,false);
 await assert.rejects(resolveStoredPromotion('ASAF10','starter',{env,run:s.run,now}));
 assert.equal((await s.call()).status,200);assert.equal(s.requests.size,1);
 const ids=s.calls.filter(c=>c.opt?.method==='POST').map(c=>c.opt.requestId);assert.equal(ids[0],ids[1]);
});
test('a price mismatch or owner revocation during PayPal verification cannot enable the coupon',async()=>{
 for(const key of ['badPrice','revoke']){const s=setup();s.controls[key]=true;assert.equal((await s.call()).status,503);assert.equal(s.entries()[0].enabled,false);}
});
test('quotes require discounted consent; checkout charges the coupon price and renewals survive disabling',async()=>{
 const s=setup();await s.call();const handler=createBillingHandler({env,run:s.run,now:()=>now,api:s.api});
 const body={action:'promo-quote',planId:'starter',promoCode:'asaf10'},quote=await (await handler(request('billing',body,s.customer.cookie))).json();assert.equal(quote.promotion.monthlyPrice,19.8);
 assert.equal((await handler(request('billing',{...body,action:'subscribe',consent:consentFor('starter')},s.customer.cookie))).status,400);
 assert.equal((await handler(request('billing',{...body,action:'subscribe',consent:quote.promotion.consent,price:1},s.customer.cookie))).status,200);
 const sub=s.calls.find(c=>c.path==='/v1/billing/subscriptions');assert.equal(sub.opt.body.plan_id,'P-DISCOUNT1');
 await s.call({action:'toggle',code:'ASAF10',planId:'starter',enabled:false});
 assert.equal((await handler(request('billing',body,s.customer.cookie))).status,422);
 const identity=await billingIdentity(s.customer.record.id,{env,run:s.run}),record=await readBilling(identity,{env,run:s.run});
 const updated=await syncSubscription(identity,record,{env,run:s.run,api:s.api,now:now+86400000});assert.equal(entitlement(updated,now+86400000).status,'paid');assert.equal(updated.priceContract.monthlyPriceCents,2200);
 s.controls.badPrice=true;assert.equal((await s.call({action:'toggle',code:'ASAF10',planId:'starter',enabled:true})).status,503);assert.equal(s.entries()[0].enabled,false);
 s.controls.offline=true;assert.equal((await handler(request('billing',body,s.customer.cookie))).status,503);
});
