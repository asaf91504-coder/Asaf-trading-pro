// Use observed wick prices. Never interpolate a zone or project a missing level.
export function priceResearchLevels(bars,{latestBarMayBePartial=true}={}){
 if(!Array.isArray(bars)||bars.length<21)return null;
 const recent=bars.slice(-200),last=recent.at(-1)?.close;
 if(recent.some(b=>![b?.low,b?.high,b?.close].every(x=>Number.isFinite(x)&&x>0)||b.low>b.close||b.high<b.close))return null;
 const prior=recent.slice(-21,-1);
 const high=Math.max(...prior.map(b=>b.high)),low=Math.min(...prior.map(b=>b.low));
 // Suppress nearly overlapping lines within 10% of a typical recent candle.
 // Retain the nearest observed price, never an average of the two levels.
 const spacing=prior.map(b=>b.high-b.low).sort((a,b)=>a-b)[9]*0.1;
 function candidates(field,sign,extreme){
  const values=new Set();
  const end=recent.length-(latestBarMayBePartial?1:0);
  // Two bars on each side of a swing, including equal-price plateaus.
  // A closing breach retires the level until a new pivot forms.
  for(let i=2;i<end-2;i++){
   const price=recent[i][field];
   if(sign*(price-last)<=0)continue;
   let start=i;
   while(start>0&&recent[start-1][field]===price)start--;
   if(start<2||![start-2,start-1,i+1,i+2].every(j=>sign*(price-recent[j][field])>0))continue;
   if(!recent.slice(i+1,end).some(b=>sign*(b.close-price)>0))values.add(price);
  }
  // An unfinished candle touching the previous boundary has not broken it.
  if(sign*(extreme-last)>0||(latestBarMayBePartial&&extreme===last&&high>low))values.add(extreme);
  const sorted=[...values].sort((a,b)=>sign*(a-b));
  return sorted.filter((price,i)=>!i||Math.abs(price-sorted[0])>=spacing).slice(0,2);
 }
 return {support:candidates('low',-1,low),resistance:candidates('high',1,high),
  brokenRangeHigh:last>high?high:null,brokenRangeLow:last<low?low:null,
  asOf:recent.at(-1).date,referenceClose:last,latestBarMayBePartial,
  basis:'Nearest unbroken two-sided swing prices and prior 20-bar extremes. Candidate levels only. A partial bar can set the reference but cannot confirm a swing.',
  barsUsed:recent.length};
}
