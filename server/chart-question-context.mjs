import {researchPrice} from '../research-price.mjs';
import {chartIndicators,indicatorSnapshot} from '../chart-indicators.mjs';
import {priceResearchLevels} from '../price-research-levels.mjs';
export function completedWeekSummary(bars,symbol="",now=Date.now()){
 const weeks=new Map();
 for(const b of bars){
  const date=new Date(b.date.slice(0,10)+'T00:00:00Z');
  if(!Number.isFinite(date.getTime()))return null;
  date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
  const key=date.toISOString().slice(0,10);
  const w=weeks.get(key)||{date:key,open:b.open,high:b.high,low:b.low};
  w.high=Math.max(w.high,b.high);w.low=Math.min(w.low,b.low);w.close=b.close;
  weeks.set(key,w);
 }
 // For US equities a completed Friday closes the week even before Monday opens.
 const tail=bars.at(-1),day=tail?.date?.slice(0,10);
 const friday=new Date(day+'T00:00:00Z');
 const includeFinal=/^(NASDAQ|NYSE|AMEX|NYSEARCA):/.test(symbol)&&friday.getUTCDay()===5&&
  now>=friday.getTime()+86400000&&tail.complete!==false&&tail.is_final!==false&&!tail.is_partial&&!tail.intraperiod;
 const closed=Array.from(weeks.values()).slice(1,includeFinal?undefined:-1);
 if(closed.length<21)return null;
 const last=closed.at(-1);
 return {method:includeFinal?'Daily bars through closed Friday '+day+'. Dates are Mondays.':'Weekly aggregation of daily bars. First and newest weeks omitted. Dates are Mondays.',last,atr14:indicatorSnapshot(closed).atr14,priorClose:closed.at(-2).close,sma20:closed.slice(-20).reduce((s,b)=>s+b.close,0)/20,levels:priceResearchLevels(closed,{latestBarMayBePartial:false}),pivots:chartPivots(closed,false)};
}
export function chartPivots(bars,partial){
 const closed=partial?bars.slice(0,-1):bars;
 if(closed.length<7)return null;
 const peaks=[],troughs=[],iLast=closed.length-1;
 for(let i=Math.max(2,closed.length-100);i<=iLast-2;i++){
  const adjacent=[i-2,i-1,i+1,i+2];
  if(adjacent.every(j=>closed[j].high<closed[i].high))peaks.push({i,date:closed[i].date,value:closed[i].high});
  if(adjacent.every(j=>closed[j].low>closed[i].low))troughs.push({i,date:closed[i].date,value:closed[i].low});
 }
 const {rsi14}=chartIndicators(closed);
 for(const p of peaks)p.rsi14=rsi14[p.i]??null;
 const [a,b]=peaks.slice(-2),last=closed.at(-1);
 const recentLow=closed.slice(-10).reduce((x,y)=>y.low<=x.low?y:x);
 const next=closed[closed.indexOf(recentLow)+1];
 const body=Math.abs(recentLow.open-recentLow.close);
 const lower=Math.min(recentLow.open,recentLow.close)-recentLow.low;
 const upper=recentLow.high-Math.max(recentLow.open,recentLow.close);
 const hammerCheck={date:recentLow.date,body,lower,upper,rule:'Lower shadow >= twice nonzero body, upper <= body. Confirm on next close above high. Check preceding downtrend separately.',shape:body>0&&lower>=2*body&&upper<=body,nextCloseAboveHigh:next?next.close>recentLow.high:null};
 const line=a&&b&&b.value<a.value?b.value+(b.value-a.value)*(iLast-b.i)/(b.i-a.i):null;
 const high=peaks.at(-1),low=high&&troughs.filter(p=>p.i<high.i).at(-1);
 return {asOf:last.date,hammerCheck,peaks:peaks.slice(-3),troughs:troughs.slice(-3),
  descendingHighLine:line>0?{level:line,closeAbove:last.close>line,wickOnly:last.high>line&&last.close<=line}:null,
  lastConfirmedUpswing:low&&high.value>low.value?{low,high,retracement:[0.382,0.5,0.618].map(r=>[r,high.value-r*(high.value-low.value)])}:null};
}
export function suppliedPosition(question,atr,language,side){
 // Only unambiguous price forms. Dates, percentages, share counts and
 // indicator periods must not be interpreted as executed prices.
 const m=question.match(/(?:נכנסתי|קניתי|אני בשורט|my entry|i bought|entered at)(?:\s+(?:ל[־-]?[A-Z.]{1,10}|על\s+[A-Z.]{1,10}|את\s+[A-Z.]{1,10}))?\s*(?:במחיר(?: של)?|ב|מ|at|is)?[\s:־$-]*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?![\d/%]|[.,]\d|\s*(?:מניות|יחידות|shares|אחוז))/iu);
 if(!m)return null;
 const entry=Number(m[1].replaceAll(',','')),direction=side==='short'?-1:1;
 const explicit=question.match(/(?:סטופ(?: לוס)?|stop(?: loss)?)\s*(?:של|ב|at|is)?[\s:־$-]*(\d+(?:\.\d+)?)(?![\d/%]|[.,]\d|\s*(?:ATR|אחוז))/iu);
 const risk=explicit?direction*(entry-Number(explicit[1])):Number.isFinite(atr)?2*atr:null;
 if(!(entry>0&&risk>0&&entry-direction*risk>0&&entry+2*direction*risk>0))return null;
 const fmt=researchPrice;
 const plan={entry,stop:entry-direction*risk,oneR:entry+direction*risk,twoR:entry+direction*2*risk,risk};
 const label=language==='he'?'תרחיש לפי הכניסה שציינת':'Scenario using supplied entry';
 const result=label+' '+fmt(entry)+' · '+(language==='he'?'סטופ ':'Stop ')+fmt(plan.stop)+(explicit?'':' (2×ATR)')+' · 1R '+fmt(plan.oneR)+' · 2R '+fmt(plan.twoR);
 return {plan,result};
}
