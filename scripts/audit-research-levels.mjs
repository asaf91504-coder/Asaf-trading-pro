// Offline only: node scripts/audit-research-levels.mjs /private/snapshots.json
// No external calls and no licensed candles committed to this repository.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {priceResearchLevels} from '../price-research-levels.mjs';
import {entryStopScenario} from '../entry-stop-scenario.mjs';
import {closedSetupAtr14} from '../server/setup-atr.mjs';
import {referenceLevels,referenceScenario} from './level-reference.mjs';
import {candlePriceIssue} from '../candle-quality.mjs';
import {validCandleTime} from '../candle-time.mjs';
const close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(b));
const raw=readFileSync(process.argv[2],'utf8'),snapshots=JSON.parse(raw);
if(!Array.isArray(snapshots)||!snapshots.length)throw Error('Expected non-empty snapshot array');
const results=snapshots.map(({symbol,source,bars,latestBarMayBePartial:partial})=>{
 const errors=[];
 if(typeof partial!=='boolean'||!Array.isArray(bars)||bars.length<21||bars.some((b,i)=>!validCandleTime(b?.date)||candlePriceIssue(b)||(i&&b.date<=bars[i-1].date)))return {symbol,status:'invalid snapshot'};
 const current=priceResearchLevels(bars,{latestBarMayBePartial:partial}),expected=referenceLevels(bars,partial);
 for(const kind of ['support','resistance']){
  if(JSON.stringify(current?.[kind])!==JSON.stringify(expected[kind]))errors.push({field:kind,actual:current?.[kind],expected:expected[kind]});
  for(const item of current?.evidence?.[kind]||[]){
   const candle=bars.find(b=>b.date===item.anchorDate);
   if(!candle||candle[kind==='support'?'low':'high']!==item.price)errors.push({field:kind+' anchor',item});
  }
 }
 const closed=partial?bars.slice(0,-1):bars,checks=[];
 for(const side of ['long','short']){
  const plan=entryStopScenario(bars,{provenance:'server-provider-cache',source,interval:'1day',latestBarMayBePartial:partial},side),ref=referenceScenario(bars,partial,side);
  if(plan.available!==Boolean(ref))errors.push({field:side+' availability',actual:plan.available,expected:Boolean(ref)});
  if(ref&&plan.available){
   for(const [field,value] of Object.entries(ref))if(!close(plan[field],value))errors.push({field:side+' '+field,actual:plan[field],expected:value});
   const setupAtr=closedSetupAtr14({bars:closed,interval:'1day',barPolicy:'previous-daily-sessions',latestBarMayBePartial:false,summary:{date:closed.at(-1).date}});
   if(!close(setupAtr,ref.atr14))errors.push({field:'scanner ATR',actual:setupAtr,expected:ref.atr14});
   if(Math.abs(Number(plan.stop.toFixed(2))-Number(ref.stop.toFixed(2)))>0.0100001)errors.push({field:side+' displayed stop',actual:plan.stop,expected:ref.stop});
   checks.push({side,atrDelta:Math.abs(plan.atr14-ref.atr14),stopDelta:Math.abs(plan.stop-ref.stop)});
  }
 }
 return {symbol,source,bars:bars.length,from:bars[0].date,asOf:bars.at(-1).date,levelCounts:{support:current?.support.length,resistance:current?.resistance.length},checks,errors,status:errors.length?'fail':'pass'};
});
console.log(JSON.stringify({snapshotSha256:createHash('sha256').update(raw).digest('hex'),snapshots:results.length,passed:results.filter(r=>r.status==='pass').length,results},null,2));
if(results.some(r=>r.status!=='pass'))process.exitCode=1;
