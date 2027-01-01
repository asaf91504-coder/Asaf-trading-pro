// Use narrow, explicit input contracts. Missing operands must not default to zero.
const clean=s=>String(s??'').replace(/(\d),(?=\d{3}(?:\D|$))/gu,'$1').replace(/[־–]/gu,' ').replace(/\s+/gu,' ');
const num=(s,re)=>{const m=s.match(re);return m?Number(m[1]):NaN};
const ok=(...a)=>a.every(x=>Number.isFinite(x)&&x>0&&x<1e12);
const f=(x,d=2)=>x.toLocaleString('en-US',{maximumFractionDigits:d});
const magnitude=(s,re)=>{const m=s.match(re);return m?Number(m[1])*(m[2]==='אלף'?1000:m[2]==='מיליון'?1e6:1):NaN};
// Fixed-price stops, independent of operand order. Restrict to exactly
// three quoted dollar amounts so fees, extra targets or currencies cannot
// be silently dropped. Use integer price ticks at the supplied precision.
function fixedStopSize(q){
 if(!/(?:כמות|כמה|מספר מניות)/u.test(q)||!/(?:מניות|יחידות|כמות)/u.test(q)||!/(?:דולר|\$)/u.test(q)||
   /(?:חוזים|אופציות|קריפטו|ביטקוין|אירו|ש״ח|ש"ח|אחוז|[%₪]|שקל|סנט|אלף|מיליון|עמל|עלות|עלויות|החלקה|יעד|מרווח|מינוף|מס |פי |סיכון לסיכוי|atr|[-−]\s*\d|\d,\d)/iu.test(q))return null;
 const amounts=q.match(/\d+(?:\.\d+)?/gu)||[];
 if(amounts.length!==3||amounts.some(x=>(x.split('.')[1]?.length||0)>4))return null;
 const entry=num(q,/(?:כניסה|נכנס|לונג|שורט)(?: שלי)?\s*(?:היא|הוא|ב|מ|:|=)?\s*\$?(\d+(?:\.\d+)?)/u);
 const stop=num(q,/(?:סטופ|מחיר עצירה)(?: שלי)?\s*(?:הוא|ב|:|=)?\s*\$?(\d+(?:\.\d+)?)/u);
 const budget=num(q,/(?:סיכון|מסכן|להפסיד|לסכן)(?: שלי)?\s*(?:עד|של|הוא|:|=)?\s*\$?(\d+(?:\.\d+)?)/u);
 if(!ok(entry,stop,budget)||entry===stop||/שורט/.test(q)!==(stop>entry)||(/לונג/.test(q)&&stop>entry))return null;
 const ticks=[entry,stop,budget].map(v=>Math.round(v*10000));
 if(!ticks.every(Number.isSafeInteger))return null;
 const risk=Math.abs(ticks[0]-ticks[1]),quantity=Math.floor(ticks[2]/risk);
 return 'לפי תקציב הסיכון בלבד, עד '+f(quantity)+' מניות. המרחק מהכניסה לסטופ הוא '+f(risk/10000,4)+' דולר למניה. ההפסד המתוכנן בביצוע בסטופ הוא '+f(quantity*risk/10000,4)+' דולר, לפני עמלות והחלקה.';
}
export function financeSolution(question,history=[]){
 const q=clean(question);
 // Unchanged net earnings: currency cancels from the percentage. No
 // currency label can be inferred from the chart or a preceding example.
 if(/(?:EPS|רווח למניה)/iu.test(q)&&/(?:בלי שינוי ברווח|ללא שינוי ברווח|הרווח (?:נשאר קבוע|לא השתנה))/u.test(q)&&
    (q.match(/\d+(?:\.\d+)?/gu)||[]).length===3&&!/(?:ריבית|מס |דילול|מיליארד|אלף|באמצע|רבעון|הנפקה|חוב|הפסד|%|[-−]\s*\d)/u.test(q)){
  const profit=num(q,/(?:הרוויחה|רווח נקי|הרווח הוא) (?:של )?(\d+(?:\.\d+)?) מיליון/u);
  const shares=num(q,/(?:יש לה|עם|בעלת|היו לה|לחברה) (\d+(?:\.\d+)?) מיליון מניות/u);
  const retired=num(q,/(?:רכשה|קנתה|קונה|רוכשת) (?:בחזרה|חזרה) (\d+(?:\.\d+)?) מיליון/u);
  if(ok(profit,shares,retired)&&retired<shares){
   const left=shares-retired;
   return 'בהנחה שהרכישה משפיעה על כל התקופה, הרווח למניה עולה ב־'+f(100*retired/left,4)+'%. מספר המניות יורד מ־'+f(shares,4)+' מיליון ל־'+f(left,4)+' מיליון. באותן יחידות מטבע, הרווח למניה עולה מ־'+f(profit/shares,4)+' ל־'+f(profit/left,4)+'.';
  }
 }
 const size=fixedStopSize(q);
 if(size)return size;
 const inflation=/דפוס זה יחזור|אותו דפוס/u.test(q)&&/שנתי/u.test(q)&&q.match(/^מדד המחירים עלה (\d+(?:\.\d+)?)% ברבעון הראשון וירד (\d+(?:\.\d+)?)% ברבעון השני/u);
 if(inflation&&ok(+inflation[1],+inflation[2])&&+inflation[2]<100){
  const half=(1+inflation[1]/100)*(1-inflation[2]/100);
  return 'האינפלציה השנתית היא '+f((half**2-1)*100,4)+'%. מכפילים את גורמי השינוי של שני הרבעונים, מעלים את המכפלה בריבוע ומחסרים 1.';
 }
 // Answer only when every required operand is explicitly bound to its role.
 // Other self-contained problems continue through the arithmetic model.
 if(/לונג/.test(q)&&/מתחת לכניסה/.test(q)&&/הלוך חזור/.test(q)&&/מניות (?:שלמות|לכל היותר)/.test(q)&&!/שורט|מימוש חלקי|מס רווח|החלקה/.test(q)){
  const budget=num(q,/(?:מסכן|סיכון של) (\d+(?:\.\d+)?) דולר/);
  const entry=num(q,/כניסה (?:ב ?)?(\d+(?:\.\d+)?)/),atr=num(q,/ATR (?:של )?(\d+(?:\.\d+)?)/i);
  const factor=num(q,/סטופ (?:של )?(\d+(?:\.\d+)?) ATR/i),fees=num(q,/הלוך חזור (\d+(?:\.\d+)?) דולר למניה/);
  const fill=num(q,/ביצוע בפועל ב ?(\d+(?:\.\d+)?)/),risk=atr*factor+fees;
  if(ok(budget,entry,atr,factor,fill,risk)&&fees>=0&&entry>atr*factor&&fill<entry&&Number.isSafeInteger(Math.floor(budget/risk))){
   const n=Math.floor(budget/risk+1e-10);
   if(n*risk<=budget+1e-8)return 'לפי מגבלת הסיכון בלבד אפשר לקנות עד '+f(n)+' מניות שלמות. הסטופ הוא '+f(entry-atr*factor,4)+' דולר. הסיכון למניה כולל עלויות הוא '+f(risk,4)+' דולר, ובסך הכול '+f(n*risk)+' דולר בסטופ. בביצוע ב־'+f(fill,4)+' ההפסד כולל העלויות הוא '+f(n*(entry-fill+fees))+' דולר.';
  }
 }
 if(/מניה/.test(q)&&/מול השקל/.test(q)&&/איזון בשקלים/.test(q)&&/המטבע לא משתנה/.test(q)&&!/עמל|דיבידנד|מס |גידור/.test(q)){
  const loss=num(q,/יורדת ב ?(\d+(?:\.\d+)?)%/),gain=num(q,/הדולר מתחזק ב ?(\d+(?:\.\d+)?)%/);
  const scale=(1-loss/100)*(1+gain/100);
  if(ok(loss,gain,scale)&&scale<1)return 'התשואה השקלית היא '+f((scale-1)*100,4)+'%. אחרי שילוב שינוי המניה ושינוי המטבע נשארו '+f(scale*100,4)+'% מהשווי המקורי. בשער חליפין קבוע נדרשת עלייה של '+f((1/scale-1)*100,4)+'% במחיר המניה בדולרים כדי לחזור לאיזון.';
 }
 if(/קונה בחזרה/.test(q)&&/הריבית מוכרת/.test(q)&&/שנה שלמה/.test(q)&&/רווח למניה/.test(q)&&!/דילול|צמיחה|שינוי ברווח/.test(q)){
  const profit=num(q,/רווח נקי (\d+(?:\.\d+)?) מיליון/),shares=num(q,/(\d+(?:\.\d+)?) מיליון מניות קונה/);
  const bought=num(q,/קונה בחזרה (\d+(?:\.\d+)?) מיליון מניות/),debt=num(q,/חוב של (\d+(?:\.\d+)?) מיליון/);
  const rate=num(q,/בריבית (\d+(?:\.\d+)?)% לשנה/),tax=num(q,/מס (\d+(?:\.\d+)?)%/);
  if(ok(profit,shares,bought,debt,rate)&&shares>bought&&tax>=0&&tax<=100){
   const cost=debt*rate/100*(1-tax/100),eps=(profit-cost)/(shares-bought);
   return 'בהנחת רכישה בתחילת השנה ושאר התנאים קבועים, הרווח למניה הוא '+f(eps,4)+' לעומת '+f(profit/shares,4)+' לפני הרכישה. השינוי הוא '+f((eps*shares/profit-1)*100,4)+'%. עלות הריבית אחרי מס היא '+f(cost,4)+' מיליון. מחלקים רווח של '+f(profit-cost,4)+' מיליון ב־'+f(shares-bought,4)+' מיליון מניות.';
  }
 }
 if(/מתחת לממוצע/.test(q)&&/הממוצע קבוע/.test(q)){
  const prices=q.match(/חשב לפי (\d+(?:\.\d+)?) ו ?(\d+(?:\.\d+)?)(?:\.(?!\d)|[? ]|$)/u);
  const pct=num(q,/עלייה של (\d+(?:\.\d+)?)%/);
  if(prices&&ok(+prices[1],+prices[2],pct)&&+prices[1]<+prices[2]){
   const [,start,target]=prices.map(Number),after=start*(1+pct/100);
   return (Math.abs(after-target)<1e-8?'כן. ':after<target?'לא. העלייה אינה מספיקה. ':'לא. העלייה תעבור את הממוצע. ')+'לפי המחירים שנתת, עלייה של '+f(pct,4)+'% מ־'+f(start,4)+' תביא את המחיר לכ־'+f(after,4)+'. כדי להגיע לממוצע הקבוע נדרשת עלייה של כ־'+f((target/start-1)*100)+'% לפי ('+f(target,4)+' ÷ '+f(start,4)+' − 1) × 100. בסיס העלייה הוא המחיר הנמוך יותר.';
  }
 }
 if(/סטופ מקורי/.test(q)&&/הסיכון המקורי לפני עלויות/.test(q)&&/סכום הקנייה/.test(q)){
  const legs=q.match(/(\d+) מניות בלונג ב ?([\d.]+), סטופ מקורי (\d+(?:\.\d+)?)\. נמכרו (\d+) ב ?([\d.]+), אחר כך (\d+) ב ?([\d.]+) והשאר ב ?(\d+(?:\.\d+)?)\. עלויות כוללות (\d+(?:\.\d+)?) דולר/);
  if(legs){
   const [n,entry,stop,a,x,b,y,z,cost]=legs.slice(1).map(Number),left=n-a-b;
   if(ok(n,entry,stop,a,x,b,y,z,left)&&cost>=0&&stop<entry){
    const net=a*(x-entry)+b*(y-entry)+left*(z-entry)-cost,risk=n*(entry-stop);
    return 'התוצאה נטו היא '+f(net)+' דולר, כלומר '+f(net/risk)+'R או '+f(100*net/(n*entry))+'% מסכום הקנייה.\nתוצאות שלושת המימושים בדולרים הן '+[a*(x-entry),b*(y-entry),left*(z-entry)].map(v=>f(v)).join(', ')+'. מסכומן הופחתו עלויות של '+f(cost)+' דולר. הסיכון המקורי לפני עלויות הוא '+f(n)+' × ('+f(entry)+' − '+f(stop)+') = '+f(risk)+' דולר. סכום הקנייה היה '+f(n*entry)+' דולר.';
   }
  }
 }
 const prev=clean(history.filter(t=>t?.role==='user').at(-1)?.content);
 if(/גידור/.test(q)&&/חוזים/.test(q)&&/לפני גידור|התיק עצמו/.test(q)&&/בלי עמלות|ללא עמלות/.test(q)&&/בטא/.test(prev)){
  const value=magnitude(prev,/תיק (?:מניות )?(?:של )?(\d+(?:\.\d+)?)\s*(אלף|מיליון)?/);
  const price=num(prev,/בשער (\d+(?:\.\d+)?)/),mult=num(prev,/מכפיל (\d+(?:\.\d+)?)/),n=num(q,/(\d+(?:\.\d+)?) חוזים/);
  const beta=num(prev,/עם בטא (\d+(?:\.\d+)?)/),goal=num(prev,/יעד בטא (\d+(?:\.\d+)?)/);
  const move=num(q,/מדד (?:מזנק|עולה|עלה) (?:ב )?(\d+(?:\.\d+)?)%/),gain=num(q,/תיק (?:עצמו )?(?:עולה|עלה) (?:רק )?(?:ב )?(\d+(?:\.\d+)?)%/);
  if(ok(value,price,mult,n,move,gain,beta)&&goal>=0&&goal<beta&&Number.isInteger(n)&&!/לונג|קניתי/.test(q)){
   const gross=value*gain/100,loss=n*price*mult*move/100,net=gross-loss;
   return 'התוצאה הכוללת היא '+(net<0?'הפסד של ':net>0?'רווח של ':'איזון של ')+f(Math.abs(net))+' דולר ('+f(net/value*100,3)+'%).\nבהנחה שהחוזים בשורט ועלו כמו המדד, ההפסד בהם הוא '+f(n)+' × '+f(price*mult)+' × '+f(move)+'% = '+f(loss)+' דולר. התיק הרוויח '+f(gross)+' דולר לפני הגידור. בטא היא אומדן לרגישות למדד. בפועל התיק עלה רק '+f(gain)+'% לעומת '+f(beta*move,3)+'% לפי הבטא, ולכן הגידור עלה יותר מהעלייה בתיק.';
  }
 }
 if(/דרישת תחזוקה/.test(q)&&/חוב קבוע/.test(q)&&/לונג/.test(q)&&/מקטינה את החוב/.test(q)){
  const count=num(q,/(\d+(?:\.\d+)?) מניות/),debt=num(q,/חוב קבוע (?:של )?(\d+(?:\.\d+)?)/),rate=num(q,/תחזוקה (?:של )?(\d+(?:\.\d+)?)%/)/100;
  const price=num(q,/מחיר (?:קופץ מטה|יורד|ירד|נופל) ל ?(\d+(?:\.\d+)?)/);
  if(ok(count,debt,rate,price)&&rate<1){
   const allowed=count*price*(1-rate);
   return 'מחיר הגבול הוא כ־'+f(debt/(count*(1-rate)))+' דולר למניה. הוא מתקבל מחלוקת החוב בכמות המניות כפול '+f(100*(1-rate))+'% במכנה.\nבמחיר '+f(price)+' שווי הפוזיציה הוא '+f(price*count)+' דולר, והחוב המרבי הוא '+f(allowed)+' דולר. בהנחה שההפקדה מקטינה את החוב בלבד, נדרשים '+f(Math.max(0,debt-allowed))+' דולר נוספים.';
  }
 }
 if(/תזרים חופשי לפירמה/.test(q)&&/צמיחה נצחית/.test(q)&&/מיליון מניות/.test(q)){
  const cashflow=num(q,/בעוד שנה (\d+(?:\.\d+)?) מיליון/),g=num(q,/צמיחה נצחית (\d+(?:\.\d+)?)%/),r=num(q,/שיעור היוון (\d+(?:\.\d+)?)%/);
  const debt=num(q,/חוב (\d+(?:\.\d+)?)/),cash=num(q,/עודפי מזומן (\d+(?:\.\d+)?)/),shares=num(q,/(\d+(?:\.\d+)?) מיליון מניות/);
  if(ok(cashflow,r,shares)&&g>=0&&cash>=0&&debt>=0&&!/מיליארד|אלף/.test(q)){
   const valuation=rate=>{
    if(rate<=g)return 'בהיוון של '+f(rate)+'% אין שווי סופי במודל הזה. שיעור ההיוון חייב להיות גבוה משיעור הצמיחה הנצחית.';
    const ev=cashflow*100/(rate-g),equity=ev-debt+cash;
    return 'בהיוון של '+f(rate)+'% השווי למניה הוא '+f(equity/shares)+'. שווי הפעילות הוא '+f(ev)+' מיליון לפי התזרים הבא חלקי פער הריביות. לאחר הפחתת החוב והוספת עודפי המזומן נותרו '+f(equity)+' מיליון לחלוקה בין '+f(shares)+' מיליון מניות.';
   };
   const revised=num(q,/ההיוון (?:ירד|יעלה|ישתנה) ל ?(\d+(?:\.\d+)?)%/);
   return valuation(r)+(Number.isFinite(revised)?'\n'+valuation(revised):'');
  }
 }
 if(/באותו מרווח/.test(q)&&/לפני הפקיעה/.test(q)&&/קניתי קול/.test(prev)&&/מכרתי קול/.test(prev)){
  const paid=num(prev,/קניתי קול \d+(?:\.\d+)? בפרמיה (\d+(?:\.\d+)?)/),sold=num(prev,/מכרתי קול \d+(?:\.\d+)? בפרמיה (\d+(?:\.\d+)?)/),mult=num(prev,/מכפיל (\d+(?:\.\d+)?)/);
  const bid=num(q,/שקניתי (?:הוא )?(\d+(?:\.\d+)?)/),ask=num(q,/שמכרתי (?:הוא )?(\d+(?:\.\d+)?)/);
  if(ok(paid,sold,mult,bid,ask)&&paid>sold&&!/חוזים|יחידות/.test(q)){
   const open=(paid-sold)*mult,close=(bid-ask)*mult;
   return 'לפני הפקיעה הרווח אינו מובטח. לפי מחירי הביצוע שנתת, הרווח נטו בסגירה הוא '+f(close-open)+' ליחידת מרווח אחת לפני עמלות ומימון.\nעלות הפתיחה הייתה '+f(open)+'. בסגירה מקבלים ('+f(bid)+' פחות '+f(ask)+') × '+f(mult)+' = '+f(close)+'. ערך הזמן והתנודתיות משפיעים על שתי האופציות עד לפקיעה.';
  }
 }
 if(/אופציות אירופיות/.test(q)&&/ללא דיבידנד/.test(q)&&/בעוד שנה/.test(q)&&/ללא עלויות/.test(q)){
  const s=num(q,/מחיר המניה (\d+(?:\.\d+)?)/),k=num(q,/מימוש (\d+(?:\.\d+)?)/),rate=num(q,/ריבית שנתית אפקטיבית (\d+(?:\.\d+)?)%/),c=num(q,/קול (\d+(?:\.\d+)?)/),p=num(q,/פוט (\d+(?:\.\d+)?)/);
  if(ok(s,k,c,p)&&rate>=0){
   const pv=k/(1+rate/100),diff=s+p-c-pv;
   return (Math.abs(diff)<1e-8?'השוויון מתקיים.':'השוויון אינו מתקיים. ')+( 'קול פחות פוט הוא '+f(c-p)+', לעומת מניה פחות הערך הנוכחי של המימוש, '+f(s-pv)+'.')+(Math.abs(diff)<1e-8?'': '\nבמודל ללא עלויות ובהנחת אפשרות למימון ולמכירה בחסר, '+(diff>0?'קונים קול ומפקידים '+f(pv)+', מוכרים פוט ומוכרים את המניה בחסר.':'קונים מניה ופוט, מוכרים קול ולווים '+f(pv)+'.')+' נותר תקבול תיאורטי של '+f(Math.abs(diff))+' ליחידת בסיס היום. התזרימים בפקיעה מתקזזים בשני מצבי המימוש.');
  }
 }
 return null;
}

export function balancedATR(question,comparison){
 const q=clean(question),rows=comparison?.rows;
 if(!comparison?.sameSession||rows?.length!==2||!/(?:לחלק|חלוקה|משקל)/u.test(q)||!/ATR/iu.test(q)||!/שווה בדולר|סיכון שווה|תנועה שווה/u.test(q))return null;
 const total=num(q,/(\d+(?:\.\d+)?) דולר/);
 if(!ok(total)||!rows.every(r=>ok(r.atr14,r.close)))return null;
 const pct=rows.map(r=>Number((100*r.atr14/r.close).toFixed(2)));
 if(!ok(...pct))return null;
 const first=Math.round(100*total*pct[1]/(pct[0]+pct[1]))/100;
 return 'חלוקה לפי ATR יחסי מעוגל לשתי ספרות, בהנחת שברי מניות וללא עלויות. המשקל של כל מניה הוא אחוז ה־ATR של השנייה חלקי סכום שני האחוזים.\n'+rows.map((r,i)=>{
  const amount=i?total-first:first;
  return r.symbol.split(':').at(-1)+' · '+f(amount)+' × '+f(pct[i])+'% = '+f(amount*pct[i]/100)+' דולר';
 }).join('\n')+'\nהשוויון הוא בגודל התנועה לפי ATR, לא בהסתברות להפסד.';
}

export function distanceLeaders(q,c){
 if(!c?.sameSession||c.rows?.length!==2||!/התנגדות/.test(q)||!/(?:ממוצע ה?יומי |MA)20(?!\d)/i.test(q)||!/מובילה בשניהם/.test(q)||/ATR|קרובה יותר|מעל הממוצע|רחוקה יותר|שבועי/i.test(q))return null;
 if(!c.rows.every(r=>ok(r.close,r.sma20)&&Number.isFinite(r.distanceToResistancePct)&&r.distanceToResistancePct>=0))return null;
 const data=c.rows.map(r=>({name:r.symbol.split(':').at(-1),res:r.distanceToResistancePct,gap:Number((100*(r.close/r.sma20-1)).toFixed(2))}));
 const rank=fn=>Math.sign(fn(data[0])-fn(data[1]));
 const a=rank(x=>x.res),b=rank(x=>Math.abs(x.gap));
 const winner=n=>n===0?'שוויון':data[n>0?0:1].name;
 return (a*b===0?'יש שוויון לפחות במדד אחד.':a===b?'כן.':'לא.')+' בהשוואת מרחקים מוחלטים, המובילה במרחק להתנגדות היא '+winner(a)+', והמובילה בפער מממוצע 20 היא '+winner(b)+'.\n'+data.map(x=>x.name+' · עד להתנגדות '+f(x.res)+'% · מול ממוצע 20 '+f(x.gap)+'%').join('\n')+'\nפער שלילי מציין סגירה מתחת לממוצע. לפי קרבה לממוצע התוצאה היא '+winner(-b)+'.';
}

// Use a single Wilder series for the latest closed session and its prior window.
export function peerATR({indicators,close,lastCandleTime}){
 const current=indicators.atr14,baseline=indicators.atr14Previous20;
 const atr14=Number.isFinite(current)?current:null;
 const mean=baseline?.mean;
 return {lastCandleTime,atr14,atr14Previous20:Number.isFinite(mean)?baseline:null,
  atrPercent:atr14!==null&&close>0?100*atr14/close:null,
  atrChangePct:atr14!==null&&Number.isFinite(mean)&&mean>0?Number(((atr14/mean-1)*100).toFixed(3)):null};
}

export function atrReport(question,comparison,language){
 if(!comparison||!/(?:\bATR(?:14)?\b|תנודתיות|volatility)/iu.test(question)||
    !/(?:ממוצע|קודמ|לעומת|שינוי|average|prior|previous|mean|change|20)/iu.test(question))return '';
 const he=language==='he',missing=he?'אין מספיק נתונים':'insufficient data';
 const format=n=>Number.isFinite(n)?String(Number(n.toPrecision(6))):missing;
 const lines=[he?'ATR14 מול ממוצע 20 הנרות הקודמים':'ATR14 vs. mean of the previous 20 bars'];
 for(const r of comparison.rows){
  const delta=r.atrChangePct;
  const change=delta===null?(r.atr14Previous20?.mean===0?(he?'ממוצע אפס, אין אחוז שינוי':'zero mean, change undefined'):missing):
   (delta>0?'+':'')+format(delta)+'%';
  lines.push(r.symbol+' ('+r.lastCandleTime+') · '+format(r.atr14)+' / '+format(r.atr14Previous20?.mean)+' · '+change);
 }
 if(!comparison.sameSession)lines.push(he?'תאריכי הייחוס שונים. אין דירוג לאותו יום.':'Reference dates differ. No same-session ranking.');
 return lines.join('\n');
}
