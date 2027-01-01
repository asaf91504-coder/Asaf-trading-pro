// Offline word problems with supplied figures. Never use a chart as an input
// just because it happens to be open in the same conversation.
export function financeExercise(q){
 if(typeof q!=='string'||q.length>1600||!/\d/.test(q)||/סנן|תסרוק|חפש לי|מצא לי|הצג גרף|נתח את|(?<!מניות )(?<!הריבית ה)חדשות|פורסם|בזמן אמת|https?:/iu.test(q))return false;
 if(/הנח שהממוצע קבוע|בהנחה שהממוצע קבוע/u.test(q)&&/חשב לפי/u.test(q)&&/\d+%/.test(q))return true;
 if(/סטופ מקורי/.test(q)&&/נמכרו/.test(q)&&/עלויות כוללות/.test(q))return true;
 if(/הפקדה|משיכה/.test(q)&&/משוקללת (?:הזמן|הכסף)|תזרימי המשקיע/.test(q)&&(q.match(/\d+/g)||[]).length>=2)return true;
 const numbers=q.match(/\d+(?:[.,]\d+)?/g)||[];
 // Identify independent quantities rather than a fixed question prefix.
 const riskInput=/(?:סיכון|לסכן|מסכן|להפסיד|הפסד מ(?:רבי|קסימלי)|\brisk\b)/iu.test(q);
 const stopInput=/(?:סטופ|עצירה|\b(?:stop|atr)\b)/iu.test(q);
 const entryInput=/(?:כניסה|נכנס|קונה|קניתי|לונג|שורט|\b(?:entry|enter|buy|long|short)\b)/iu.test(q);
 const fxInput=/(?:דולר|USD|מטבע)/iu.test(q)&&/(?:שקל|ש[״"]ח|₪|ILS)/iu.test(q);
 const changes=q.match(/\d+(?:\.\d+)?\s*(?:%|אחוז(?:ים)?|percent)/giu)||[];
 const suppliedRisk=numbers.length>=3&&riskInput&&entryInput&&stopInput;
 const suppliedFx=fxInput&&changes.length>=2&&/(?:מני[יה]|נייר|נכס|השקע|תיק|קרן|stock|share|asset|portfolio)/iu.test(q);
 const suppliedEPS=/(?:מניות|shares)/iu.test(q)&&/(?:רווח|הרוויח|earnings|income)/iu.test(q)&&/(?:רכיש[תה]|בחזרה|חוזרת|buyback|repurchas|EPS)/iu.test(q);
 if(numbers.length>=2&&/(?:תרגיל|תרחיש|דוגמה|מקרה) (?:מסחר |פיננסי |השקעה )?היפותטי(?:ת)?/u.test(q)&&!/(?:מקורות|באינטרנט|בדוק אם|ברשת|לפי הדוח|של חברת|נתוני אמת)/u.test(q))return true;
 // Supplied-data tasks can contain words like "shares" or "how many"
 // without requesting a stock screen. Keep live and named-asset requests out.
 if(numbers.length>=2&&!/(?:מקורות|באינטרנט|חפש|בדוק ברשת|דוח(?:ות)? |[12]\d{3} (?:לעומת|מול|עד) [12]\d{3}|(?:בשנת|ברבעון האחרון|לשנת) |אתמול|(?<!של )היום|עכשיו|עדכני|לאחרונה|מניית|תמצא|תמליץ|מניות עם|מניות מעל|מניות מתחת|מניות שיש|מניות שעומדות|(?:תן|תביא|הצג|תציג|תכתוב|תרשום|מחפש|מצא) (?:לי )?(?:[0-9]+ )?מניות|תיק ההשקעות שלי|מחיר נוכחי|לפני שנה|בשבוע|\$[a-z]|\b(?:scan|screen|today|latest|find|current)\b)/iu.test(q)){
  const inputs=/(?:בתרחיש|בהנחה|היפותטי|נתונ(?:ה|ים)? |חשב|כמה|מהו|מהי|מה ה|איזו|באיזו|בכמה|עגל|calculate|assume|given|how many)/iu.test(q);
  const metrics=/(?:מח[״"]מ מתוקן|מרווח האשראי|ציטוט דולר|הסתברות ההעלאה|חוזה FRA|פורוורד|ריבית ספוט|ספוט דולר|שיעור הגבייה|הסתברות הכשל|נומינלי|ריאלית|שיעור האינפלציה|מדד המחירים|דפלייטור|ריבית אפקטיבית|רווח נקי|רווח למניה|מניות מונפקות|חוב של|הון חוזר|עלויות|עלות |תוחלת|איזון|ממונפת|תשואה שקלית|גודל הפוזיציה|סיכון|מסכן|סטופ|קמירות|קופון|תשואה לפדיון|שער חליפין|תזרים|מכפיל|דיבידנד|גידור|בטא|תנודתיות|סטיית תקן|\b(?:EPS|WACC|DCF|IRR|NPV|duration|convexity|position size|break.even)\b)/iu.test(q);
  const ticker=q.match(/\b[A-Z]{2,6}\b/g)?.some(t=>! /^(?:ATR|FRA|EPS|WACC|DCF|IRR|NPV|USD|ILS|ETF|EBITDA|EBIT|ROE|ROIC|FCF|FX|CAGR|RSI|MACD)$/.test(t));
  if(!ticker&&(suppliedRisk||suppliedFx||suppliedEPS))return true;
  if(!ticker&&inputs&&metrics&&(numbers.length>=3||/%/.test(q)||/היפותטי|בתרחיש|בהנחה/.test(q)))return true;
 }
 return numbers.length>=2&&/(?:דרישת תחזוקה|מחיר הגבול לביטחונות|שיעור היוון|צמיחה נצחית|שוויון קול|אופציות אירופיות|באותו מרווח|פרמיה.{0,70}פקיעה|גידור.{0,120}(?:מדד|בטא)|maintenance margin|put.call parity|perpetual growth)/iu.test(q);
}
