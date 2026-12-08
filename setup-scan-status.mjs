import {flowCopy} from './novice-flow-copy.mjs';
export function setupScanStatus(data,language='he'){
 const date=value=>{if(value==null||value==='')return '—';const stamp=new Date(value);return Number.isFinite(stamp.getTime())?stamp.toLocaleString(language):'—'};
 const running=data.progress?.complete===false;
 const last=running?data.updatedAt:data.completedAt||data.updatedAt;
 const parts=[flowCopy(running?'lastBatch':'lastCycle',language)+': '+date(last),flowCopy(running?'nextBatch':'nextCycle',language)+': '+date(data.nextUpdateAt)];
 if(running)parts.push(flowCopy('inProgress',language,{processed:new Intl.NumberFormat(language).format(data.progress.processed),total:new Intl.NumberFormat(language).format(data.progress.total)}));
 if(data.stale)parts.push(flowCopy('delayed',language));
 if(data.partial)parts.push(flowCopy('partial',language));
 return parts.join(' · ');
}
