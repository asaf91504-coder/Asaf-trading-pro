// Deliberately match standalone broad-market questions only. A selected ticker
// is not user intent. Do not swallow chart commands or specific stock questions.
const localizedStarter=new Set([
 'Que penses-tu du marché aujourd’hui','Wie schätzt du den Aktienmarkt heute ein',
 'O que você acha do mercado hoje','Что думаешь о рынке сегодня',
 'ما رأيك في سوق الأسهم اليوم','你怎么看今天的股市','今日の株式市場をどう見ていますか',
].map(normalizeMarketQuestion));
function normalizeMarketQuestion(value){
 return value.normalize('NFKC').trim().replace(/^[¿¡]+/u,'').replace(/\s*[?!؟？！.]+$/u,'').replace(/[‘’]/gu,"'").replace(/\s+/gu,' ');
}
const broadMarketPatterns=[
 /^(?:מה (?:קורה|המצב) בשוק(?: האמריקאי)?|מה מצב (?:השוק|שוק המניות)(?: האמריקאי)?|סקירת (?:השוק|שוק המניות))(?: (?:היום|עכשיו|כרגע))?(?:[,،]? (?:כולל|עם) (?:עליות וירידות|תמיכות והתנגדויות|שינוי באחוזים)(?: (?:וגם|ו) ?(?:תמיכות והתנגדויות|שינוי באחוזים))?)?$/u,
 /^(?:what(?:'s| is) happening (?:in|with) (?:the )?(?:us )?(?:stock )?market|(?:give me )?(?:a )?(?:us )?market (?:overview|update))(?: (?:today|now|right now))?(?: (?:with|including) (?:moves|support and resistance)(?: and (?:support and resistance|percentage changes))?)?$/iu,
 /^(?:(?:מה (?:אתה חושב|דעתך) על|איך מתנהג|מה קורה (?:עם|ב)) (?:שוק המניות(?: האמריקאי)?|השוק(?: האמריקאי)?)|(?:מה קורה|מה המצב|איך המצב|איך המסחר) בשוק(?: האמריקאי)?)(?: (?:של )?(?:היום|עכשיו|כרגע))?$/u,
 /^(?:(?:תן לי |תעשה לי )?סקיר(?:ה (?:של|על)|ת) (?:השוק|שוק המניות)(?: האמריקאי)? (?:היום|עכשיו|כרגע)|איך (?:השוק|שוק המניות)(?: האמריקאי)? (?:היום|עכשיו|כרגע))$/u,
 /^(?:what do you think (?:of|about) (?:the )?(?:(?:us|u\.s\.|american) )?(?:stock )?market|how is (?:the )?(?:(?:us|u\.s\.|american) )?(?:stock )?market(?: doing)?|what(?:'s| is) happening (?:in|with) (?:the )?(?:(?:us|u\.s\.|american) )?(?:stock )?market|(?:give me )?(?:a )?(?:(?:u\.s\.|us) )?(?:stock )?market (?:overview|update|recap))(?:(?: for)? (?:today|right now))?$/iu,
 /^(?:qué opinas (?:del|sobre el) mercado(?: estadounidense)? hoy|cómo (?:va|está) el mercado(?: estadounidense)? hoy)$/iu,
];
export function currentUSMarketIntent(value){
 if(typeof value!=='string'||value.length>220)return false;
 // Accept a bounded request for the same market metrics after the question.
 // Keep ticker, chart-control and regional follow-ups out of this route.
 const q=normalizeMarketQuestion(normalizeMarketQuestion(value).replace(/(?:[?!.]\s*|[,،]\s*)(?:תן|הצג|תציג)(?: לי)? (?:שינוי באחוזים(?: במדדים)?|עליות וירידות|תמיכות והתנגדויות)(?:[,،] תמיכות והתנגדויות)?(?: בקצרה)?$/u,''));
 return hebrewSession(value)!==null||yesterdayUSMarketIntent(value)||localizedStarter.has(q)||broadMarketPatterns.some(pattern=>pattern.test(q));
}

// Separate the location and date from the wording of a Hebrew recap.
// Only consume known market phrases, never a ticker or another region.
function hebrewSession(value){
 const q=normalizeMarketQuestion(value).replace(/[\u200e\u200f\u2066-\u2069]/gu,'')
  .replace(/ארה(?:["״“”׳]|'{1,2})?ב|ארצות הברית/gu,'ארהב')
  .replace(/[,،?!]/gu,' ').replace(/\s+/gu,' ').trim()
  .replace(/^(?:בבקשה |תוכל |אפשר |תן לי |תעשה לי |תגיד לי |תסכם לי )+/u,'')
  .replace(/ (?:בבקשה|בקצרה|ולמה|ומה השפיע עליו)$/u,'');
 // Only discard a tail consisting entirely of index names and recap fields.
 // Unknown words (tickers, other countries, chart commands) keep their own route.
 const tail=q.search(/ (?:תן|תציג|הצג|כולל|עם|פרט|ציין) /u);
 if(tail>0){
  const rest=q.slice(tail).replace(/[.־-]/gu," ").replace(/(?:s\s*&\s*p\s*500|nasdaq(?: composite)?|dow(?: jones)?|[ולב]*נאסד[״"]?ק|קומפוזיט|[ולב]*דאו|ג[׳']ונס)/giu,' ')
   .replace(/(?:^|\s)(?:ו?(?:תן|לי|הצג|תציג|פרט|ציין|כולל|עם|את|תאריך|שינוי|שינויים|יומי|באחוזים|אחוזים|המדדים|במדדים|מה|לפי|הדיווחים|הניע|השפיע|על|המסחר|מקורות|ומקורות|ל|ב))(?=\s|$)/gu,' ');
  if(!rest.replace(/[.־%\s-]/gu,''))return hebrewSession(q.slice(0,tail));
 }
 const dates=q.match(/(?:^| )(?:של )?(?:אתמול|היום|עכשיו|כרגע)(?= |$)/gu);
 if(q.includes('MARKET')||!dates||dates.length!==1)return null;
 const core=q.replace(dates[0],'').trim();
 const market=core.replace(/(?:^| )(?:[בהל]?שוק(?: ההון| המניות)?|המסחר|בבורסה|המדדים)(?: האמריקאי(?:ים|ת)?| (?:ב|של )?(?:ארהב|וול סטריט))?(?= |$)|(?:^| )(?:בוול סטריט|וול סטריט)(?= |$)/u,' MARKET').trim();
 if(!/^(?:(?:מה (?:היה|קרה|קורה|המצב|מצב|התרחש|עבר על|הניע את|השפיע על)|איך(?: היה| עבר| נסגר| הסתיים| התנהל| מתנהג)?|סקירת|סיכום|סקירה (?:של|על)|למה|מדוע) MARKET(?: (?:עלה|ירד|עלו|ירדו|נסגר|הסתיים|זינק|נפל))?|MARKET)$/u.test(market))return null;
 return dates[0].endsWith('אתמול')?'yesterday':'current';
}
// Recognize a session by its subject and date in any order. Restrict the
// vocabulary here because this route imposes US scope even on a blank chart.
// Leave mixed topics, other regions and named assets to ordinary research.
function sessionBySubject(value){
 const words=normalizeMarketQuestion(value).toLowerCase()
  .replace(/[\u200e\u200f\u2066-\u2069]/gu,'')
  .replace(/ארה["״׳']?ב|ארצות הברית|\bu\.s\.?\b|united states/gu,' us ')
  .replace(/s\s*&\s*p\s*500|אס אנד פי 500/gu,' sp500 ')
  .replace(/וול סטריט|wall street/gu,' wallstreet ')
  .replace(/נאסד[״"׳']?ק/gu,'נאסדק').replace(/[?!,.،:־–-]/gu,' ').trim().split(/\s+/u);
 if(words.filter(w=>/^(?:אתמול|yesterday)$/u.test(w)).length!==1)return false;
 let subject=false;
 for(const word of words){
  if(/^(?:[ובלה]{0,2}(?:שוק|מדדים|מסחר|בורסה|בורסת|נאסדק|דאו)|sp500|wallstreet|stocks|market|indexes|indices|nasdaq|dow)$/u.test(word)){subject=true;continue}
  if(!/^(?:אתמול|yesterday|אחי|היי|אפשר|בבקשה|לי|את|של|על|ל|ו|ב|ה|וב|ול|או|גם|עם|מול|מה|ומה|איך|ואיך|למה|ולמה|מדוע|ומדוע|מתי|סגר|סגרו|נסגר|נסגרו|ננעל|ננעלו|נגמר|הסתיים|הלך|קרה|היה|היו|עשו|עבר|עלה|עלו|ירד|ירדו|נפל|נפלו|ירוק|אדום|תעשה|סדר|במה|שקרה|תסכם|תן|ספר|תפרט|סיכום|סקירת|בקצרה|מניות|המניות|ההון|יום|ביום|אמריקה|האמריקאי|האמריקאית|האמריקאיים|האמריקאים|קומפוזיט|ג[׳']ונס|us|the|in|did|how|was|what|happened|and|why|finish|perform|close|closed|move|fall|rise|recap|stock|american|jones|composite)$/u.test(word))return false;
 }
 return subject;
}
const yesterdayPatterns=[
 /^(?:מה (?:היה|קרה) (?:אתמול בשוק(?: המניות)?(?: האמריקאי)?|בשוק(?: המניות)?(?: האמריקאי)? אתמול)|איך (?:היה|נסגר) השוק(?: האמריקאי)? אתמול|(?:תן לי )?(?:סקירת השוק|סיכום המסחר) (?:של )?אתמול)$/u,
 /^(?:what happened in (?:the )?(?:us )?(?:stock )?market yesterday|how did (?:the )?(?:us )?(?:stock )?market close yesterday|yesterday's (?:us )?market recap)$/iu,
];
export function yesterdayUSMarketIntent(value){
 return typeof value==='string'&&value.length<=220&&(sessionBySubject(value)||hebrewSession(value)==='yesterday'||yesterdayPatterns.some(re=>re.test(normalizeMarketQuestion(value))));
}
