// Independent QA oracle: no production calculation imports. Group equal-price
// runs instead of scanning individual pivots; use explicitly weighted ATR.
export function referenceLevels(input, partial=false) {
 if(input.length<21)return null;
 const bars=input.slice(-200),last=bars.at(-1).close,closed=partial?bars.slice(0,-1):bars;
 const prior=bars.slice(-21,-1),minimumGap=prior.map(b=>b.high-b.low).sort((a,b)=>a-b)[9]/10;
 function side(field,above){
  const eligible=x=>above?x>last:x<last, stronger=(x,y)=>above?x>y:x<y,runs=[];
  closed.forEach((b,i)=>{
   const r=runs.at(-1);if(r&&r.value===b[field])r.end=i;else runs.push({value:b[field],begin:i,end:i});
  });
  const valid=[];
  for(const r of runs){
   if(!eligible(r.value)||r.begin<2||r.end+2>=closed.length)continue;
   const surrounding=[...closed.slice(r.begin-2,r.begin),...closed.slice(r.end+1,r.end+3)];
   if(surrounding.every(b=>stronger(r.value,b[field]))&&closed.slice(r.end+1).every(b=>!stronger(b.close,r.value)))valid.push(r.value);
  }
  const boundary=prior.reduce((a,b)=>stronger(a,b[field])?a:b[field],prior[0][field]);
  if(eligible(boundary)||(partial&&boundary===last&&Math.max(...prior.map(b=>b.high))>Math.min(...prior.map(b=>b.low))))valid.push(boundary);
  const order=[...new Set(valid)].sort((a,b)=>above?a-b:b-a);
  return order.length?[order[0],...order.slice(1).filter(p=>Math.abs(p-order[0])>=minimumGap).slice(0,1)]:[];
 }
 return {support:side('low',false),resistance:side('high',true)};
}
export function referenceAtr(bars){
 if(bars.length<15)return null;
 const ranges=bars.slice(1).map((b,i)=>Math.max(b.high,bars[i].close)-Math.min(b.low,bars[i].close));
 const seed=ranges.slice(0,14).reduce((a,b)=>a+b,0)/14,k=ranges.length-14,q=13/14;
 return seed*q**k+ranges.slice(14).reduce((sum,tr,i)=>sum+tr/14*q**(k-1-i),0);
}
export function referenceScenario(input,partial=false,side='long'){
 const bars=partial?input.slice(0,-1):input;if(bars.length<21)return null;
 const window=bars.slice(-21,-1),support=Math.min(...window.map(b=>b.low)),resistance=Math.max(...window.map(b=>b.high)),atr14=referenceAtr(bars);
 if(!(atr14>0)||!(resistance>support))return null;
 const direction=side==='long'?1:-1;
 const entry=(direction===1?resistance:support)+direction*atr14/4,stop=entry-direction*atr14*2;
 return entry>0&&stop>0?{support,resistance,atr14,entry,stop}:null;
}
