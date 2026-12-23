import test from 'node:test';
import assert from 'node:assert/strict';
import {createOwnerDashboardHandler} from '../netlify/functions/owner-dashboard.mjs';
import {storageKey} from '../server/storage.mjs';
import {digest} from '../server/auth-core.mjs';
import {recordKey} from '../server/billing.mjs';
import {bonusUsedKey} from '../server/credits.mjs';
import {dashboardCopy,dashboardFields} from '../owner-dashboard-copy.mjs';
const owner='00000000-0000-0000-0000-000000000001',id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const now=Date.parse('2026-12-23T00:30:00+02:00'),token='a'.repeat(64);
const env={CONTEXT:'production',ASAF_PUBLIC_AUTH_ENABLED:'true',ASAF_EXTERNAL_SERVICES_APPROVED:'true',ASAF_REDIS_REST_URL:'https://example.upstash.io/',ASAF_REDIS_REST_TOKEN:'fake',ASAF_CHAT_OWNER_MEMBER_ID:owner,ASAF_ADMIN_MEMBER_IDS:owner+','+id(2)};
const key=name=>storageKey(name,env);
function fixture(){
 const db=new Map(),calls=[];
 const put=(k,v)=>db.set(k,typeof v==='string'?v:JSON.stringify(v));
 const member=(n,{enabled=true,createdAt,bill,index=true,gift=0}={})=>{
  const m=id(n),hash=digest('test'+n),identity=digest('billing:'+hash);
  put(key('auth:member:'+m),{id:m,version:'v',enabled,createdAt});
  if(index)put(key('auth:index:'+m),hash);
  if(bill)put(recordKey(identity,env),bill);
  if(gift)put(bonusUsedKey(identity,env),String(gift));
  return identity;
 };
 member(1);member(2);member(3,{createdAt:now-1000,bill:{paidUntil:now+100000,subscriptionId:'I-1',subscriptionStatus:'ACTIVE',planId:'starter',creditAnchor:now-1000}});
 member(4,{createdAt:now-3600000,bill:{paidUntil:0,cashAccess:{source:'cash',from:now-1000,until:now+5000},bonusCredits:200},gift:2});
 member(5,{bill:{trialStartedAt:now-2000,trialEndsAt:now-2000+7*86400000,trialTotalCredits:50,paidUntil:0}});
 member(6,{enabled:false,index:false});member(7,{bill:{subscriptionId:'I-2',subscriptionStatus:'APPROVAL_PENDING',paidUntil:0}});
 const testIdentity=member(8,{bill:{bonusCredits:100},gift:20});
 const localEnv={...env,ASAF_INTERNAL_TESTER_BILLING_IDS:testIdentity};
 const billingIdentity=digest('billing:'+digest('test3'));
 put(key('credits:'+billingIdentity+':paid:'+(now-1000)+':0'),'10');
 put(key('auth:session:'+digest(token)),{id:owner,version:'v',expires:Date.now()+60000});
 const run=async args=>{
  calls.push(args);const [op,...rest]=args;
  if(op==='GET')return db.get(rest[0])??null;
  if(op==='MGET')return rest.map(k=>db.get(k)??null);
  if(op==='SCAN'){const members=[...db.keys()].filter(k=>k.startsWith(key('auth:member:')));return rest[0]==='0'?['1',members.slice(0,4)]:['0',[members[0],...members.slice(4)]];}
  throw Error('Unexpected write');
 };
 const req=()=>new Request('https://asafpro.com/.netlify/functions/owner-dashboard',{headers:{cookie:'asaf_session='+token}});
 return {db,calls,run,req,localEnv,handler:createOwnerDashboardHandler({env:localEnv,run,now:()=>now}),put};
}
test('owner gets deduplicated current accounts, real signup dates, separated payment and gift use, no writes',async()=>{
 const f=fixture(),r=await f.handler(f.req()),s=await r.json();
 assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);
 assert.equal(s.registered,8);assert.equal(s.enabled,7);assert.equal(s.disabled,1);assert.equal(s.internal,3);
 assert.equal(s.newToday,1);assert.equal(s.unknownSignupDate,6);
 assert.equal(s.recurringPaid,1);assert.equal(s.cashPaid,1);assert.equal(s.trial,1);assert.equal(s.other,1);assert.equal(s.billingUnknown,1);
 assert.equal(s.giftUsed,2);assert.equal(s.currentBaseUsed,10);assert.equal(s.creditUnknown,2);
 assert.ok(!JSON.stringify(s).includes(owner));assert.ok(f.calls.every(c=>['SCAN','GET','MGET'].includes(c[0])));assert.ok(!f.calls.some(c=>c.some(x=>String(x).includes('auth:user:'))));
});
test('ordinary customer and non-owner admin cannot access aggregates, anonymous rejected',async()=>{
 const f=fixture();for(const n of [2,3]){
  f.put(key('auth:session:'+digest(token)),{id:id(n),version:'v',expires:Date.now()+60000});
  assert.equal((await f.handler(f.req())).status,403);
 }assert.equal((await f.handler(new Request('https://asafpro.com/.netlify/functions/owner-dashboard'))).status,401);
 assert.ok(!f.calls.some(c=>c[0]==='SCAN'));
});
test('storage failure and incomplete cursor never return false zero',async()=>{
 const f=fixture();
 for(const failure of [()=>{throw Error('offline')},()=>['1',[]]]){
  const run=async args=>args[0]==='SCAN'?failure():f.run(args);
  const r=await createOwnerDashboardHandler({env:f.localEnv,run,now:()=>now})(f.req());
  assert.equal(r.status,503);assert.equal((await r.json()).registered,undefined);
 }
});
test('owner logout during read discards result',async()=>{
 const f=fixture(),run=async args=>{const value=await f.run(args);if(args[0]==='SCAN')f.db.delete(key('auth:session:'+digest(token)));return value};
 assert.equal((await createOwnerDashboardHandler({env:f.localEnv,run,now:()=>now})(f.req())).status,401);
});
test('dashboard labels exist in all ten languages',()=>{
 for(const lang of ['he','en','ar','es','fr','de','pt','ru','zh','ja'])assert.equal(dashboardCopy(lang).length,dashboardFields.length+6);
});
