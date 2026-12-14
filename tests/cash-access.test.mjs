import test from 'node:test';
import assert from 'node:assert/strict';
import {billingIdentity,entitlement,nextMonth,paidSubscriptionGuard,recordKey} from '../server/billing.mjs';
import {creditStatus,bonusUsedKey} from '../server/credits.mjs';
import {storageKey} from '../server/storage.mjs';
const start=Date.UTC(2026,11,14,19),until=nextMonth(start);
const member={id:'ordinary-member'},env={ASAF_BILLING_ENABLED:'true',ASAF_WEEKLY_CREDITS_ENABLED:'true'};
const record={paidUntil:0,bonusCredits:200,giftChatEnabled:true,cashAccess:{source:'cash',from:start,until}};
test('cash access is paid for exactly one calendar month and does not renew',()=>{
 assert.equal(until,Date.UTC(2027,0,14,19));
 assert.equal(entitlement(record,start-1).status,'expired');
 assert.equal(entitlement(record,start).status,'paid');
 assert.equal(entitlement(record,until-1).canCancel,false);
 assert.equal(entitlement(record,until).status,'expired');
 assert.equal(entitlement({...record,cashAccess:{...record.cashAccess,source:'trial'}},start).status,'expired');
});
test('cash customer passes strict gate only during the paid period and uses the existing gift ledger',async()=>{
 const index=storageKey('auth:index:'+member.id,env);
 const state=new Map([[index,'a'.repeat(64)]]);
 const run=async ([op,key])=>{assert.equal(op,'GET');return state.get(key)??null;};
 const id=await billingIdentity(member.id,{env,run});state.set(recordKey(id,env),JSON.stringify(record));state.set(bonusUsedKey(id,env),'3');
 assert.equal(await paidSubscriptionGuard(member,{env,run,now:start}),null);
 assert.equal((await paidSubscriptionGuard(member,{env,run,now:until})).status,402);
 const active=await creditStatus(member.id,{env,run,now:start});
 const expired=await creditStatus(member.id,{env,run,now:until});
 assert.equal(active.baseLimit,0);assert.equal(active.bonusRemaining,197);
 assert.equal(expired.planId,'gift');assert.equal(expired.bonusRemaining,197);
});
