import {SETUP_WEEK_MS,withinSetupWeek} from './setup-lifetime.mjs';

// Anchor to the server response and elapsed browser time. Changing the device's
// date or timezone must neither extend nor shorten an approval's publication.
export function setupClock(serverNow,tick=()=>performance.now()){
 const receivedAt=tick();
 const now=()=>Number.isFinite(serverNow)?serverNow+Math.max(0,tick()-receivedAt):NaN;
 return {now,remaining(items){
  const current=now();
  const delays=items.filter(item=>withinSetupWeek(item.approvedAt,current))
   .map(item=>Date.parse(item.approvedAt)+SETUP_WEEK_MS-current);
  return delays.length?Math.min(...delays):null;
 }};
}
