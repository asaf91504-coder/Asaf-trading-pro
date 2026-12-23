import {command,storageKey} from './storage.mjs';
import {digest} from './auth-core.mjs';
import {cashAccessUntil,entitlement,recordKey} from './billing.mjs';
import {bonusCreditTotal,bonusUsedKey} from './credits.mjs';
import {creditWindow} from './plans.mjs';

const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const parse=raw=>raw==null?null:JSON.parse(raw);
const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'});
const count=value=>{if(value!=null&&!/^(0|[1-9]\d*)$/.test(String(value)))throw Error('Invalid credit count');const n=Number(value??0);if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid credit count');return n};
// Bounded cursor scan includes invite/password accounts absent from auth:members.
// No KEYS, customer email/password records, provider calls, writes or migrations.
export async function ownerDashboard({env=process.env,run=command,now=Date.now()}={}){
 const prefix=storageKey('auth:member:',env),keys=new Set();
 let cursor='0',pages=0;
 do{
  if(++pages>32)throw Error('Incomplete member scan');
  const page=await run(['SCAN',cursor,'MATCH',prefix+'*','COUNT','500'],{env});
  if(!Array.isArray(page)||page.length!==2||!/^\d+$/.test(String(page[0]))||!Array.isArray(page[1]))throw Error('Invalid scan');
  cursor=String(page[0]);
  for(const key of page[1]){
   if(typeof key!=='string'||!key.startsWith(prefix)||!uuid.test(key.slice(prefix.length)))throw Error('Invalid member key');
   keys.add(key);
   if(keys.size>1000)throw Error('Dashboard capacity exceeded');
  }
 }while(cursor!=='0');
 const read=async names=>{
  const result=[];
  const all=Array.from(names);
  for(let i=0;i<all.length;i+=100){
   const part=all.slice(i,i+100),rows=await run(['MGET',...part],{env});
   if(!Array.isArray(rows)||rows.length!==part.length)throw Error('Incomplete read');
   result.push(...rows);
  }
  return result;
 };
 const members=Array.from(keys),raw=await read(members);
 const admins=new Set((env.ASAF_ADMIN_MEMBER_IDS||'').split(',').map(s=>s.trim()));
 const testers=new Set((env.ASAF_INTERNAL_TESTER_BILLING_IDS||'').split(',').map(s=>s.trim()).filter(s=>/^[a-f0-9]{64}$/.test(s)));
 const records=raw.map((value,i)=>{
  const member=parse(value);
  if(!member||member.id!==members[i].slice(prefix.length)||typeof member.enabled!=='boolean')throw Error('Member changed');
  return member;
 });
 if(!records.some(m=>m.id===env.ASAF_CHAT_OWNER_MEMBER_ID&&m.enabled===true))throw Error('Owner missing from scan');
 const indexes=await read(records.map(m=>storageKey('auth:index:'+m.id,env)));
 const summary={asOf:new Date(now).toISOString(),registered:records.length,enabled:0,disabled:0,internal:0,newToday:0,unknownSignupDate:0,recurringPaid:0,otherPaid:0,cashPaid:0,trial:0,giftChat:0,other:0,billingUnknown:0,giftUsed:0,currentBaseUsed:0,creditUnknown:0};
 const customers=[];
 for(let i=0;i<records.length;i++){
  const member=records[i],hash=indexes[i],identity=/^[a-f0-9]{64}$/.test(hash||'')?digest('billing:'+hash):null;
  if(member.enabled)summary.enabled++;else summary.disabled++;
  if(Number.isSafeInteger(member.createdAt)&&member.createdAt>0&&member.createdAt<=now){if(day.format(member.createdAt)===day.format(now))summary.newToday++}
  else summary.unknownSignupDate++;
  if(admins.has(member.id)||testers.has(identity)){summary.internal++;continue}
  if(!identity){summary.billingUnknown++;summary.creditUnknown++;continue}
  customers.push({member,identity});
 }
 const bills=await read(customers.map(c=>recordKey(c.identity,env)));
 const gifts=await read(customers.map(c=>bonusUsedKey(c.identity,env)));
 const windows=[];
 for(let i=0;i<customers.length;i++){
  const {identity,member}=customers[i],bill=parse(bills[i]),gift=count(gifts[i]);
  if(gift>bonusCreditTotal(bill))throw Error('Invalid gift usage');
  summary.giftUsed+=gift;
  if(member.enabled){
   if(bill?.paidUntil>now&&bill.subscriptionId&&bill.subscriptionStatus==='ACTIVE')summary.recurringPaid++;
   else if(bill?.paidUntil>now)summary.otherPaid++;
   else if(cashAccessUntil(bill,now))summary.cashPaid++;
   else if(entitlement(bill,now).status==='trial')summary.trial++;
   else if(bill?.giftChatEnabled===true&&bonusCreditTotal(bill)>gift)summary.giftChat++;
   else summary.other++;
  }
  let window;
  try{window=creditWindow(bill,now)}catch{summary.creditUnknown++;continue}
  if(window)windows.push({key:storageKey('credits:'+identity+':'+window.key,env),trial:window.planId==='trial'});
 }
 const base=await read(windows.map(w=>w.key));
 for(let i=0;i<windows.length;i++){
  // No trial migration on dashboard view; an absent trial-total counter is unknown.
  if(windows[i].trial&&base[i]==null){summary.creditUnknown++;continue}
  summary.currentBaseUsed+=count(base[i]);
 }
 return summary;
}
