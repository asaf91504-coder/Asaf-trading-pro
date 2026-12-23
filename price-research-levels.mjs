import {validCandleTime} from './candle-time.mjs';

// Use observed wick prices. Never interpolate a zone or project a missing level.
export function priceResearchLevels(bars,{latestBarMayBePartial=true}={}){
 if(!Array.isArray(bars)||bars.length<21)return null;
 const recent=bars.slice(-200),last=recent.at(-1)?.close,end=recent.length-(latestBarMayBePartial?1:0);
 if(recent.some((b,i)=>!validCandleTime(b?.date)||(i>0&&b.date<=recent[i-1].date)||
  ![b.low,b.high,b.close].every(x=>Number.isFinite(x)&&x>0&&x<=1e12)||b.low>b.close||b.high<b.close||
  b.open!=null&&(!Number.isFinite(b.open)||b.open<b.low||b.open>b.high)||
  i<end&&(b.complete===false||b.is_final===false||b.is_partial===true||b.intraperiod===true)))return null;
 const prior=recent.slice(-21,-1);
 const high=Math.max(...prior.map(b=>b.high)),low=Math.min(...prior.map(b=>b.low));
 const spacing=prior.map(b=>b.high-b.low).sort((a,b)=>a-b)[9]*0.1;
 function candidates(field,sign,extreme){
  const values=new Map();
  // Two bars on either side, including equal-price plateaus. A completed
  // closing breach retires the level until a new pivot forms.
  for(let i=2;i<end-2;i++){
   const price=recent[i][field];
   if(sign*(price-last)<=0)continue;
   let start=i;
   while(start>0&&recent[start-1][field]===price)start--;
   const confirmation=[start-2,start-1,i+1,i+2];
   if(start<2||!confirmation.every(j=>sign*(price-recent[j][field])>0))continue;
   if(!recent.slice(i+1,end).some(b=>sign*(b.close-price)>0)){
    values.set(price,{price,anchorDate:recent[i].date,sourceDates:recent.slice(start,i+1).map(b=>b.date),confirmationDates:confirmation.map(j=>recent[j].date),basis:'confirmed-swing'});
   }
  }
  if((sign*(extreme-last)>0||(latestBarMayBePartial&&extreme===last&&high>low))&&!values.has(extreme)){
   const dates=prior.filter(b=>b[field]===extreme).map(b=>b.date);
   values.set(extreme,{price:extreme,anchorDate:dates.at(-1),sourceDates:dates,confirmationDates:[],basis:'prior-20-extreme'});
  }
  const sorted=[...values.values()].sort((a,b)=>sign*(a.price-b.price));
  return sorted.filter((item,i)=>!i||Math.abs(item.price-sorted[0].price)>=spacing).slice(0,2);
 }
 const evidence={support:candidates('low',-1,low),resistance:candidates('high',1,high)};
 return {support:evidence.support.map(x=>x.price),resistance:evidence.resistance.map(x=>x.price),evidence,
  brokenRangeHigh:last>high?high:null,brokenRangeLow:last<low?low:null,
  asOf:recent.at(-1).date,referenceClose:last,latestBarMayBePartial,
  basis:'Nearest unbroken two-sided swing prices and prior 20-bar extremes. Candidate levels only. A partial bar can set the reference but cannot confirm a swing.',
  barsUsed:recent.length};
}
