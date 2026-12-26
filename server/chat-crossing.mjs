export function threshold(question){
 if(!/(מתי|באיזה תאריך|when|last time)/i.test(question)||
    !/(מהשיא|מ[־-]?שיא|drawdown|from (?:the |its )?(?:high|peak))/i.test(question)||
    /שנת|חודש|שבוע|יום|תוך|year|month|week|intraday|\b(?:19|20)\d{2}\b/i.test(question))return null;
 const matches=[...question.matchAll(/(\d+(?:\.\d+)?)\s*%/g)];
 const n=Number(matches[0]?.[1]);
 return matches.length===1&&n>0&&n<100?n:null;
}

export function crossings(bars,percent){
 if(!Array.isArray(bars)||bars.length<2||!(percent>0&&percent<100))return null;
 let peak=0,below=false,last=null,count=0,previous='';
 for(const {date,close} of bars){
  if(!Number.isFinite(close)||close<=0||!/^\d{4}-\d\d-\d\d$/.test(date)||date<=previous||
     !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return null;
  if(previous&&Date.parse(date)-Date.parse(previous)>4*86400000)return null;
  peak=Math.max(peak,close);
  const drop=100*(peak-close)/peak;
  const now=drop+1e-10>=percent;
  if(now&&!below){count++;last={date,drop:drop.toFixed(2)}}
  below=now;
  previous=date;
 }
 return {count,last,from:bars[0].date,to:previous};
}

export function crossingAnswer(symbol,bars,percent,lang){
 const result=crossings(bars,percent);
 if(!result)return null;
 const {from,to,last,count}=result;
 const range=symbol+' ('+from+' – '+to+') ';
 return range+(lang==='he'
  ? 'לפי סגירות יומיות, ביחס לשיא הסגירה המצטבר בטווח, חציית סף ירידה של '+percent+'% '+(last?'נרשמה '+count+' פעמים. החצייה האחרונה בטווח הייתה ב־'+last.date+' בירידה של '+last.drop+'%.':'לא נמצאה בטווח שנבדק.')+' ייתכנו פערים בנתונים. הבדיקה אינה כוללת מסחר תוך־יומי או היסטוריה מחוץ לטווח.'
  : 'Daily closes vs running closing peak. '+percent+'% drawdown crossings: '+count+(last?'. Last in range: '+last.date+' ('+last.drop+'%).':'. None in range.')+' Coverage may have gaps. Intraday and outside dates excluded.');
}
