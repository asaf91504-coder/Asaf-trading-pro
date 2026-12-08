import {storageKey} from './storage.mjs';
import {marketAccessAllowed,marketSelection,marketSnapshotKey} from './market-feed.mjs';
const easternDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const pending=reason=>({status:'open',reason});
const positives=v=>Number.isFinite(v)&&v>0;
function missingWeekday(from,to){
 const first=Date.parse(from),last=Date.parse(to),day=86400000;
 if(!Number.isFinite(first)||!Number.isFinite(last)||last-first>7*day)return true;
 // Do not infer a first touch across a missing weekday (including holidays).
 for(let time=first+day;time<last;time+=day){
  const weekday=new Date(time).getUTCDay();if(weekday!==0&&weekday!==6)return true;
 }
 return false;
}

// Observations about a published scenario, never claims of actual fills or returns.
export function setupOutcome(item,snapshot,now){
 const scenario=item.scenario;
 if(!scenario||!['long','short'].includes(scenario.side)||![scenario.entry,scenario.stop,scenario.target].every(positives))return pending('unverified');
 const approved=Date.parse(item.approvedAt);
 if(!Number.isFinite(approved)||approved>now)return pending('unverified');
 const start=easternDate.format(approved),today=easternDate.format(now);
 if(snapshot?.source!=='Twelve Data'||snapshot.interval!=='1day'||snapshot.barPolicy!=='previous-daily-sessions'||snapshot.latestBarMayBePartial!==false||snapshot.priceAdjustment!=='splits'||snapshot.extendedHours!==false||!Array.isArray(snapshot.bars)||!snapshot.bars.some(b=>b?.date<=start))return pending('unverified');
 const errors=new Set(snapshot.volumeConflictDates||[]), seen=new Set();
 let entered=false,last=null;
 for(const bar of [...snapshot.bars].sort((a,b)=>String(a?.date).localeCompare(String(b?.date)))){
  if(!bar||typeof bar.date!=='string'||bar.date<=start||bar.date>=today)continue;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(bar.date)||seen.has(bar.date)||errors.has(bar.date)||![bar.high,bar.low].every(positives)||bar.high<bar.low)return pending('unverified');
  if(missingWeekday(last||start,bar.date))return pending('unverified');
  seen.add(bar.date);last=bar.date;
  const long=scenario.side==='long',target=long?bar.high>=scenario.target:bar.low<=scenario.target,stop=long?bar.low<=scenario.stop:bar.high>=scenario.stop;
  if(!entered){
   if(bar.low>scenario.entry||bar.high<scenario.entry)continue;
   entered=true;
   if(target||stop)return pending('ambiguous');
   continue;
  }
  if(target&&stop)return pending('ambiguous');
  if(target||stop)return {status:target?'success':'failed',reason:target?'target':'stop',asOf:bar.date};
 }
 if(!last)return pending('unverified');
 return {...pending(entered?'active':'waiting'),asOf:last};
}

export async function privateSetupOutcomes(items,{user,env,run,now}){
 if(!items.length)return [];
 const [marked,observed]=await Promise.all([
  readPrivateOutcomeMap(items,archiveKey(user,env),env,run).catch(()=>new Map()),
  readPrivateOutcomeMap(items,autoKey(user,env),env,run).catch(()=>new Map())
 ]);
 const recorded=item=>{
  if(['open','success','failed'].includes(marked.get(item.id)))return {status:marked.get(item.id),reason:'owner'};
  try{const known=JSON.parse(observed.get(item.id));if((known?.status==='success'&&known.reason==='target'||known?.status==='failed'&&known.reason==='stop')&&/^\d{4}-\d{2}-\d{2}$/.test(known.asOf))return known;}catch{}
  return null;
 };
 const keys=new Map();
 if(marketAccessAllowed(user.id,env,now)){
  // Use only already-available, entitled cache entries; no provider calls.
  for(const item of items){
   if(keys.size>=24)break;
   if(recorded(item))continue;
   try{const {symbol,interval}=marketSelection(item.symbol,'1day',env);
    keys.set(symbol,marketSnapshotKey(symbol,interval,env));
   }catch{}
  }
 }
 const records=new Map();
 if(keys.size){
  try{const values=await run(['MGET',...keys.values()],{env});
   [...keys.keys()].forEach((symbol,i)=>{try{const row=JSON.parse(values[i]);if(row?.symbol===symbol)records.set(symbol,row)}catch{}});
  }catch{}
 }
 const resolved=[];
 const archive=items.map(item=>{
  const existing=recorded(item),outcome=existing||setupOutcome(item,records.get(item.symbol.split(':').at(-1)),now);
  if(!existing&&outcome.status!=='open')resolved.push(item.id,JSON.stringify(outcome));
  return {...item,outcome};
 });
 if(resolved.length)try{await run(['EVAL',"for i=1,#ARGV,2 do redis.call('HSETNX',KEYS[1],ARGV[i],ARGV[i+1]) end return 1",'1',autoKey(user,env),...resolved],{env})}catch{}
 return archive;
}

export const ARCHIVE_STATUS_COMMIT=`-- private-setup-outcome
if redis.call('GET',KEYS[2])~=ARGV[3] or redis.call('GET',KEYS[3])~=ARGV[4] then return 0 end
local session=cjson.decode(ARGV[3]);local clock=redis.call('TIME');if session.expires<=tonumber(clock[1])*1000 then return 0 end
if ARGV[2]=='automatic' then redis.call('HDEL',KEYS[1],ARGV[1]) else redis.call('HSET',KEYS[1],ARGV[1],ARGV[2]) end
return 1`;
const archiveKey=(user,env)=>storageKey('setups:private-outcomes:'+user.id,env);
const autoKey=(user,env)=>storageKey('setups:observed-outcomes:'+user.id,env);
export const editableOutcomes=['open','success','failed','automatic'];
export async function recordPrivateSetupOutcome({id,status},{user,env,run,actor}){
 return await run(['EVAL',ARCHIVE_STATUS_COMMIT,'3',archiveKey(user,env),...actor.keys,id,status,...actor.args],{env})===1;
}
async function readPrivateOutcomeMap(items,key,env,run){
 const entries=new Map();
 for(let i=0;i<items.length;i+=200){
  const batch=items.slice(i,i+200);
  const values=await run(['HMGET',key,...batch.map(item=>item.id)],{env});
  if(Array.isArray(values))batch.forEach((item,index)=>{if(values[index])entries.set(item.id,values[index])});
 }
 return entries;
}
