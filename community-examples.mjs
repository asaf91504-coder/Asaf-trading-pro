// Educational conversations only. Never inserted into the member feed or counts.
export function communityExamples(context=null,language='he'){
 const he=String(language).startsWith('he');
 const valid=context?.presentation==='server-raster'&&/^[A-Z0-9:._-]{1,30}$/.test(context.symbol||'')&&/^\d{4}-\d{2}-\d{2}$/.test(context.latestBarTime||'');
 const source=valid?{symbol:context.symbol,date:context.latestBarTime,interval:context.interval,provider:'Twelve Data'}:null;
 const asset=source?source.symbol:he?'המניה שבחרתי':'my selected stock';
 const rows=he?[
  ['ממוצעים ומגמה','דנה',`פתחתי את ${asset}. מה כדאי לבדוק ביחס לממוצע 20 ולממוצע 150?`,'יואב','קודם בודקים את מיקום הסגירה ואת כיוון הממוצעים בגרף. עצם הופעת שני הקווים אינה אומרת שהמניה מעליהם.'],
  ['עדכניות הנתונים','מאיה','התאריך ליד הגרף שונה מהיום. איך מפרשים את זה?','איתי','בודקים את תאריך הנר האחרון ואת טווח הנרות. בגרף סוף יום משתמשים בנרות שהסתיימו, ולא מתייחסים אליהם כאל מחיר חי.'],
  ['מחזור מסחר','רוני','אפשר לקרוא לכל עלייה עם עמודת נפח גבוהה פריצה?','תמר','צריך לבדוק גם את רמת המחיר, את הסגירה ואת בסיס ההשוואה לנפח. אם הכיסוי חלקי או לא מאומת, אי אפשר להסיק שזה מחזור השוק המלא.'],
  ['תכנון סיכון','עידו','איך משווים את המרחק לסטופ למרחק ליעד?','נועה','מחשבים את ההפרש בין הכניסה לסטופ ובין הכניסה ליעד, לפי הכיוון. במחשבון אפשר לבדוק כמות וסיכון לפני ששומרים תוכנית.'],
  ['תיעוד ובדיקת תזה','גל',`איך היית מתעד מחקר על ${asset} בלי להפוך רעיון להוראת קנייה?`,'אור','הייתי רושם את מקור הנתונים ותאריך הנר, את התנאי לכניסה ומה יבטל את התרחיש. ביומן מתעדים גם מה קרה בפועל ומה נלמד.']
 ]:[
  ['Moving averages','Dana',`I opened ${asset}. What should I check around MA20 and MA150?`,'Yoav','Check the close against each average and their direction. Showing two lines does not establish that price is above them.'],
  ['Data freshness','Maya','The chart date is different from today. How should I interpret it?','Itay','Check the last candle date and interval. An end-of-day chart contains completed candles, rather than a live quote.'],
  ['Trading volume','Roni','Does a large volume bar make every rise a breakout?','Tamar','Check the price level, closing price and volume comparison. Partial or unverified coverage does not establish full-market volume.'],
  ['Planning risk','Ido','How do you compare the distance to the stop with the distance to the target?','Noa','Compare entry, stop and target in the chosen direction. Use the risk calculator to check position size and planned loss.'],
  ['Research journal','Gal',`How would you document research on ${asset}?`,'Or','Record the source, candle date, entry condition and what invalidates the scenario. Then record the actual result and lessons in the journal.']
 ];
 return {source,threads:rows.map(([topic,a,question,b,answer])=>({topic,messages:[{author:a,kind:'example',text:question},{author:b,kind:'example',text:answer}]}))};
}
