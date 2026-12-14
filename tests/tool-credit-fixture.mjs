import {fixture,seed,env as authEnv} from './identity-fixture.mjs';
import {billingIdentity,saveBilling} from '../server/billing.mjs';
export async function toolFixture({credits=50}={}){
 const f=fixture(),member=seed(f),now=Date.now();
 const env={...authEnv,ASAF_BILLING_ENABLED:'true',ASAF_WEEKLY_CREDITS_ENABLED:'true'};
 const run=async a=>{
  const n=Number(a[2]),k=a.slice(3,3+n),v=a.slice(3+n),script=a[1];
  if(a[0]==='EVAL'&&script.includes('trial-total-migration')){if(!f.db.has(k[0]))f.db.set(k[0],'0');return 1}
  if(a[0]==='EVAL'&&script.includes('weekly-credit-reserve')){
   const used=Number(f.db.get(k[0])||0);if(f.db.has(k[1]))return used;
   if(used+Number(v[0])>Number(v[1]))return -1;
   f.db.set(k[0],String(used+Number(v[0])));f.db.set(k[1],v[0]);return used+Number(v[0]);
  }
  if(a[0]==='EVAL'&&script.includes('weekly-credit-refund')){const cost=f.db.get(k[1]);if(!cost)return 0;f.db.delete(k[1]);f.db.set(k[0],String(Number(f.db.get(k[0]))-Number(cost)));return 1}
  return f.run(a);
 };
 const identity=await billingIdentity(member.record.id,{env,run});
 await saveBilling(identity,{trialStartedAt:now,trialEndsAt:now+7*86400000,trialTotalCredits:credits},{env,run});
 return {...f,run,member:{id:member.record.id},user:member,env,now};
}
