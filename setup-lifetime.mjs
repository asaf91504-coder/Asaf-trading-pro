export const SETUP_WEEK_MS=7*24*60*60*1000;
export function setupAge(approvedAt,now){
 const elapsed=now-Date.parse(approvedAt);
 return Number.isFinite(elapsed)&&elapsed>=0?elapsed:null;
}
export function withinSetupWeek(approvedAt,now){const age=setupAge(approvedAt,now);return age!==null&&age<SETUP_WEEK_MS;}
export function isArchivedSetup(approvedAt,now){const age=setupAge(approvedAt,now);return age!==null&&age>=SETUP_WEEK_MS;}
