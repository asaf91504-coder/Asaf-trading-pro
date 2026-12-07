import {setupQuality} from './setup-quality.mjs';

const day=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value);
// Percentages are derived on the server from two completed sessions. Old cache
// entries without both dates stay unknown rather than becoming flat/zero tiles.
export function scannerVisualModel(records,{limit=50}={}){
 const unique=new Map();
 for(const record of records||[]){
  if(record?.presentation!=='derived-only'||typeof record.symbol!=='string'||!day(record.asOf))continue;
  unique.set(record.symbol,record);
 }
 const rows=[...unique.values()],counts={total:rows.length,matches:0,up:0,down:0,flat:0,unknown:0};
 const tiles=rows.map(record=>{
  const change=day(record.previousAsOf)&&record.previousAsOf<record.asOf&&Number.isFinite(record.metrics?.dailyChangePercent)?record.metrics.dailyChangePercent:null;
  const direction=change===null?'unknown':change>0?'up':change<0?'down':'flat';
  counts[direction]++;if(record.screen?.matches===true)counts.matches++;
  return {symbol:record.symbol,asOf:record.asOf,change,direction,record};
 });
 const dates=[...new Set(rows.map(r=>r.asOf))].sort();
 return {counts,dates,tiles:tiles.slice(0,Math.max(0,Math.min(50,Math.floor(limit))))};
}

export function setupVisualModel(scenario,atr14){
 const quality=setupQuality(scenario);if(!quality.valid)return null;
 const risk=Math.abs(scenario.entry-scenario.stop),reward=Math.abs(scenario.target-scenario.entry);
 if(![risk+reward,risk/scenario.entry*100,reward/scenario.entry*100,quality.riskReward].every(Number.isFinite))return null;
 return {side:scenario.side,riskPercent:risk/scenario.entry*100,rewardPercent:reward/scenario.entry*100,
  riskReward:quality.riskReward,riskShare:risk/(risk+reward),rewardShare:reward/(risk+reward),
  stopAtrMultiple:Number.isFinite(atr14)&&atr14>0?risk/atr14:null};
}
