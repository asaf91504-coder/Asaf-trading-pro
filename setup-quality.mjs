export function setupQuality({entry,stop,target,side}={}){
 if(![entry,stop,target].every(n=>Number.isFinite(n)&&n>0)||!['long','short'].includes(side))return {valid:false,riskReward:null};
 const risk=side==='long'?entry-stop:stop-entry,reward=side==='long'?target-entry:entry-target;
 return risk>0&&reward>0?{valid:true,riskReward:reward/risk}:{valid:false,riskReward:null};
}
