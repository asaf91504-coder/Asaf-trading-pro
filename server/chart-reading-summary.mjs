import {comparableDailyVolume} from '../comparable-volume.mjs';
// Derived descriptions only. Never return provider prices, bars or volumes.
export function chartReadingSummary(snapshot){
 const bars=Array.isArray(snapshot.bars)?snapshot.bars:[],last=bars.at(-1),prior=bars.at(-2);
 if(!last||last.date!==snapshot.latestBarTime||![last.open,last.close].every(n=>Number.isFinite(n)&&n>0))return null;
 const position=period=>{const recent=bars.slice(-period);if(recent.length<period||!recent.every(b=>Number.isFinite(b.close)&&b.close>0))return null;const average=recent.reduce((sum,b)=>sum+b.close,0)/period;return Math.abs(last.close-average)<=average*1e-12?'equal':last.close>average?'above':'below';};
 const complete=snapshot.interval==='1day'&&snapshot.barPolicy==='previous-daily-sessions'&&snapshot.latestBarMayBePartial===false&&/^\d{4}-\d{2}-\d{2}$/.test(last.date);
 const comparable=complete&&prior&&/^\d{4}-\d{2}-\d{2}$/.test(prior.date)&&prior.date<last.date&&Number.isFinite(prior.close)&&prior.close>0;
 const change=comparable?(last.close/prior.close-1)*100:null;
 const volume=comparableDailyVolume(bars,snapshot,{verifyWholeSeries:true});
 const volumeTrend=volume.status==='verified'&&volume.coverage==='consolidated'&&prior?(last.volume===prior.volume?'same':last.volume>prior.volume?'higher':'lower'):'unverified';
 return {candleDirection:last.close===last.open?'flat':last.close>last.open?'up':'down',changePercent:Number.isFinite(change)?change:null,ma20:position(20),ma150:position(150),volumeTrend};
}
