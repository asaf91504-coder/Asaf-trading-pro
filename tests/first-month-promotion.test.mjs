import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleSubscriptionPayments,nextMonth} from '../server/billing.mjs';
import {validatePromotionPlan} from '../server/paypal.mjs';
const start=Date.parse('2026-11-30T10:00:00Z'),second=nextMonth(start),terms={monthlyPriceCents:2200,firstMonthPriceCents:1980};
const payment=(id,time,amount)=>({id,status:'COMPLETED',time:new Date(time).toISOString(),amount_with_breakdown:{gross_amount:{currency_code:'USD',value:amount}}});
test('first month accepts one discounted payment; next month requires the full price, including after refund',()=>{
 const intro=payment('FIRST',start,'19.80'),duplicate=payment('SECONDINTRO',start+86400000,'19.80'),wrongRenewal=payment('WRONG',second,'19.80'),renewal=payment('RENEW',second,'22.00'),sub={start_time:new Date(start).toISOString()};
 assert.deepEqual(eligibleSubscriptionPayments([intro,duplicate,wrongRenewal,renewal],sub,{},terms,second+1).map(t=>t.id),['FIRST','RENEW']);
 assert.deepEqual(eligibleSubscriptionPayments([intro,duplicate,renewal],sub,{revokedTransactionIds:['FIRST']},terms,second+1).map(t=>t.id),['RENEW']);
 assert.deepEqual(eligibleSubscriptionPayments([wrongRenewal],sub,{},terms,second+1),[]);
});
test('PayPal introductory plan must charge a single discounted month then the agreed full renewal price',()=>{
 const cycle=(tenure,sequence,total,price)=>({tenure_type:tenure,sequence,total_cycles:total,frequency:{interval_unit:'MONTH',interval_count:1},pricing_scheme:{fixed_price:{value:price,currency_code:'USD'}}});
 const plan={id:'P-INTRO',status:'ACTIVE',payment_preferences:{auto_bill_outstanding:false,payment_failure_threshold:1},billing_cycles:[cycle('TRIAL',1,1,'19.80'),cycle('REGULAR',2,0,'22.00')]},promotion={duration:'first_month',monthlyPrice:19.8,regularPrice:22};
 validatePromotionPlan(plan,plan.id,promotion);
 for(const mutate of [p=>p.billing_cycles[0].total_cycles=2,p=>p.billing_cycles[1].pricing_scheme.fixed_price.value='19.80',p=>p.billing_cycles[0].frequency.interval_unit='WEEK']){const p=structuredClone(plan);mutate(p);assert.throws(()=>validatePromotionPlan(p,p.id,promotion));}
});
