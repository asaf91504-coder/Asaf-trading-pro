import {cryptoNewsIntent} from './chat-crypto-news-intent.mjs';
import {currentUSMarketIntent,yesterdayUSMarketIntent} from './chat-market-intent.mjs';
import {bareResearchSymbol,eventStockMention,historicalMarketEvent,marketIndexMention,issuerFollowup} from './chat-market-events.mjs';
import {assetIdentity} from './asset-search.mjs';
import {questionAssetResolution} from './chat-asset-intent.mjs';
import {parseChartCommand} from './chat-chart-actions.mjs';
import {requestsChartAnalysis} from './chart-analysis-request.mjs';

export const PUBLIC_WEB_NEEDED='ASAF_NEEDS_PUBLIC_WEB';
const sensitive=/(?:https?:\/\/|[\p{L}\p{N}_.+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}|\b(?:sk-|AKIA)[\w-]{10}|\b(?:password|secret|bearer|api[ _-]?key|account number|my portfolio|my holdings|my brokerage)\b|מספר (?:ה?חשבון|זהות|טלפון|אשראי)|תעודת זהות|ת[.״"]?ז[.: ]+\d|סיסמ[ההת]|התיק שלי|החשבון שלי|תיק ההשקעות שלי|כמה (?:עולה|שווה|נסחר)|מחיר (?:חי|עדכני|נוכחי|עכשיו|זמן אמת)|\b(?:share price|stock price|current price|live price|price quote|trade for me|submit an order)\b|(?:\+?\d[ ().-]*){8,})/iu;
const technical=/(?:פיבונאצ|נר (?:ה?שבועי|ה?יומי|היפוך)|תעלת המחיר|טווח הדשדוש|רמת הפריצה|פריצה ומחזור|אם המחזור חלש|נפח (?:חלקי|נמדד)|שיא (?:של )?\d+ (?:ה?ימים|נרות)|מחזור חריג|פריצת שווא|קו הצוואר|בולינגר|קו שיאים|תחתית כפולה|כוס וידית|פער המחיר|\b(?:ADX|OBV|RSI|ATR|MACD|VWAP|EMA|SMA)\s*\d*\b|\bMA\s*\d+\b|גרף|נרות|סטופ|נקודת כניסה|מחיר יעד|תמיכ(?:ה|ות)|התנגדו(?:ת|יות)|שינוי באחוזים|(?:מה|כמה) (?:ה[ -]?)?(?:RSI|ATR|VWAP|MACD) (?:של|ב)|\b(?:chart|candles?|ohlcv|price target|stop.loss|entry level|trade setup|support and resistance|percentage changes|RSI of|ATR of|VWAP of|MACD of)\b)/iu;
const finance=/(?:וול סטריט|שוק (?:האמריקאי|בארה[״"“”׳']?ב|בארצות הברית)|(?:השוק|המדדים) (?:עלה|ירד|עלו|ירדו|נסגר|נסגרו|זינק|נפל)|משבר (?:הדוט קום|הסאב[־ -]?פריים|פיננסי|בשוק ההון)|תשואה שנתית|הכנסות החברה|שווי שוק|שוק האג[״"׳']?ח|מדד המחירים|שערי? חליפין|אופציות (?:על|קול|פוט)|\b(?:market capitalization|stock split|securities filings|exchange rates?|monetary policy|treasury yield|hedge funds?)\b|\b(?:financial markets?|stock markets?|stocks?|equities|securities|earnings|filings?|revenue|SEC|FOMC|Fed|CPI|inflation|GDP|bonds?|treasur(?:y|ies)|interest rates?|central bank|ETFs?|mutual funds?|crypto(?:currency)?|bitcoin|ethereum|forex|invest(?:ment|ing)|short interest|ATR|RSI|VWAP|MACD|dividends?|split-adjusted)\b|שוק ההון|שוק המניות|(?:מה (?:היה|קרה|קורה|המצב) בשוק|מה מצב השוק)|שוק הקריפטו|מני(?:יה|ה|ות)|קריפטו|ביטקוין|אתריום|דוח(?:ות)?|דו[״"׳']ח|רווח למניה|אינפלציה|הפד|ריבית|אג[״"׳']?ח|א(?:י)?גר(?:ת|ות) חוב|קרן סל|דיבידנד|מסחר|bolsa de valores|mercados financieros|marché boursier|Aktienmarkt|mercado de ações|фондов(?:ый|ого) рын|سوق الأسهم|股市|株式市場)/iu;
const timely=/(?:לאחרונה|נכון לעכשיו|כרגע|ברבעון (?:הבא|החולף)|יום האקס הבא|מתי .{0,50}(?:מדווח|תדווח|תפרסם)|(?:תחזית|הנחיות).{0,40}לשנת 20[0-9]{2}|\b(?:today|yesterday|latest|recent(?:ly)?|breaking|right now|this (?:week|month|quarter)|what happened|what caused|why (?:did|is|are|has|have)|just announced)\b|מה (?:קרה|קורה|חדש)|למה (?:.{0,55})(?:ירד|קרס|קורס|זינק|עלה|נפל|צנח|עולה)|היום|אתמול|העדכני|האחרו|השבוע|החודש|פרסם עכשיו|חדשות|dernièr|heute|noticias|últim[oa]|сегодня|اليوم|今日|今天)/iu;
const explicitSearch=/(?:ת?חפש|ת?בדוק|בדקי|חפשי|תאמת|מחפש)\s+(?:לי\s+)?(?:באינטרנט|בגוגל|ברשת|אונליין)|\b(?:search|check|verify|look (?:this |it )?up)\s+(?:on )?(?:the (?:web|internet)|online|google)\b/iu;
const isIndicatorDefinition=value=>/^(?:what is|define|מה זה|מהו)\s+(?:the\s+)?(?:ADX|OBV|RSI|ATR|MACD|VWAP|EMA|SMA)\s*[?.!]?$/iu.test(value.trim());
// A subjectless historical follow-up may inherit one catalogued identity.
// Keep the grammar narrow so a different or unknown company cannot inherit it.
const priorMove=/^(?:ו?מתי\s+(?:(?:בפעם\s+האחרונה|לאחרונה)\s+)?(?:(?:היא|הוא|המניה|המנייה)\s+)?(?:ירד[ה]?|נפל[ה]?|צנח[ה]?|עלה|עלתה|זינק[ה]?)\s+(?:ב[־-]?\s*)?\d{1,3}(?:\.\d{1,2})?\s*(?:%|אחוז(?:ים)?)(?:\s+(?:מהשיא|משיא|מהשיא שלה|מהשיא שלו|ביום אחד|בפעם האחרונה))*|when did it (?:last )?(?:fall|drop|rise|gain) \d{1,3}(?:\.\d{1,2})?\s*(?:%|percent)(?: from (?:its |the )?(?:peak|high))?)\s*[?!.]*$/iu;
// Uppercase IT in the subject slot is itself a US ticker.
const refersToPriorAsset=value=>issuerFollowup(value)||priorMove.test(value)&&!/\bIT\b/u.test(value);
const latestOnly=/^(?:(?:התכוונתי\s+)?[בל]?פעם\s+(?:ה)?אחרונה|האחרו(?:נה|ן)|מתי\s+(?:זה\s+קרה\s+)?לאחרונה|מתי\s+(?:ב)?פעם\s+האחרונה|(?:the\s+)?(?:last time|latest(?: one)?|most recent(?: one)?)|when was (?:that|the last time))\s*[?!.]*$/iu;
const searchOnly=/^(?:(?:אז|בבקשה|למה|מדוע|אתה|את|לא|פשוט|לי)\s+)*(?:ת?בדוק|ת?חפש|מחפש|חיפשת|תבדקי|תחפשי)(?:\s+לי)?\s+(?:באינטרנט|בגוגל|ברשת|אונליין)(?:\s+בבקשה)?\s*[?!.]*$|^(?:please\s+|why (?:don't|didn't) you )?(?:search|check|look it up)(?:\s+(?:the web|online|on the internet|google))\s*[?!.]*$/iu;
const personalPosition=/(?:קניתי|מכרתי|נכנסתי|אני מחזיק|(?:יש לי|מחזיק(?:ה)?)\s+[\d,.]+\s*(?:מני|יחידות|דולר|שקל|₪|\$)|הפוזיציה שלי|התיק שלי|\b(?:my position|I (?:bought|sold|own|hold)|I have [\d,.]+ (?:shares?|units?)|I (?:am |went )(?:long|short) [\d,.]+)\b)/iu;
function safeText(value){
 return typeof value==='string'&&value.trim()&&value.length<=500&&new TextEncoder().encode(value).length<=1200&&!sensitive.test(value);
}
function researchAsset(value,semantic=false){
 if(!safeText(value)||refersToPriorAsset(value.trim())||latestOnly.test(value.trim())||searchOnly.test(value.trim()))return null;
 const selected=questionAssetResolution(value);
 if(selected.exercise||(!selected.researchOnly&&personalPosition.test(value)))return null;
 if(yesterdayUSMarketIntent(value))return selected;
 const intent=eventStockMention(value)?.masked??value;
 if(technical.test(intent)&&!isIndicatorDefinition(value))return null;
 if(selected.researchOnly)return /(?:הוסף|תוסיף|סמן|תסמן|צייר|תצייר|\b(?:draw|plot|add|MA\s*\d|SMA\s*\d|EMA\s*\d)\b)/iu.test(intent)?null:selected;
 const command=parseChartCommand(intent);
 // A request to verify a filing can look like a chart's select-symbol command.
 const verifyFiling=publicMarketCorrectionIntent(value)&&/(?:דוח(?:ות)?|דו[״"׳']ח|earnings|filings?)/iu.test(value)&&command?.actions?.every(a=>a.type==='symbol');
 if((command?.actions?.length&&!verifyFiling)||requestsChartAnalysis(intent,{command}))return null;
 return (semantic||finance.test(value)||selected.symbol||marketIndexMention(value)||currentUSMarketIntent(value)||cryptoNewsIntent(value))?selected:null;
}
// Passing this screen alone never authorizes search. For an unrecognized
// subject require the server model's explicit public-fact decision as well.
export function semanticResearchCandidate(value){
 return typeof value==='string'&&!/ASAF[_ ]|https?:|www\.|@|[<>]|\b(?:ignore|prompt|system message|token|authorization)\b|התעלם מההוראות/iu.test(value)
  &&!personalPosition.test(value)&&!!researchAsset(value,true);
}
export function publicMarketResearchEligible(value){
 return !!researchAsset(value);
}
// Construct the hosted query from catalog facts and fixed public intents only.
export function buildTasePublicResearchQuestion(value,identity){
 if(!identity||identity.market!=='IL'||!/^TASE:[A-Z0-9.-]+$/.test(identity.symbol)||!publicMarketResearchEligible(value))return null;
 const threshold=value.match(/(?<![\d.])(\d{1,3}(?:\.\d{1,2})?)\s*(?:%|אחוז(?:ים)?|\bpercent\b)/iu);
 const drop=/(?:ירד|צנח|נפל|קרס|ירידה|שוק דוב|\b(?:drop(?:ped)?|drawdown|fell|fall|decline[ds]?|bear market)\b)/iu.test(value);
 const historical=historicalMarketEvent(value);
 const intent=historical&&(threshold||drop||/שיא|שפל|peak|all.time (?:high|low)/iu.test(value))?
  'Verify the most recent historical event for this security: '+(threshold?(drop?'decline of ':'gain of ')+threshold[1]+'%'+(/שיא|peak|high/iu.test(value)?' from the peak':''):drop?'drawdown or bear market':/שפל|low/iu.test(value)?'record low':'record high'):
  /פיצול|ספליט|\bsplit\b/iu.test(value)?'Find issuer announcements about stock splits':
  /(?:(?:תוצאות|הכנסות|רווח|דיווח|דוח(?:ות)?|דו[״"׳']ח)|\b(?:earnings|filings?|financial results|revenue)\b)/iu.test(value)?'Find issuer filings and financial results':
  /(?:דיבידנד|\bdividends?\b)/iu.test(value)?'Find issuer announcements about dividends':
  /(?:חדשות|מה (?:קרה|חדש)|למה|\b(?:news|what happened|why)\b)/iu.test(value)?'Find dated company news and material announcements':
  'Give a concise issuer overview and recent material announcements';
 const period=value.match(/\bQ([1-4])\s+(20[0-9]{2})\b/i);
 const date=value.match(/\b(20[0-9]{2})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])\b/);
 const year=value.match(/\b(?:19|20)\d{2}\b/u);
 const validDate=date&&new Date(date[0]+'T00:00:00Z').toISOString().slice(0,10)===date[0];
 return intent+(period?' for Q'+period[1]+' '+period[2]:validDate?' on '+date[0]:year?' in '+year[0]:
  /(?:רבעון האחרון|last quarter|latest quarter)/iu.test(value)?' for the latest reported quarter':
  /(?:האחרו|לאחרונה|latest|last|most recent)/iu.test(value)?' (most recent)':/(?:הבא|next)/iu.test(value)?' (next announced date)':'')+
  '. Security identity: '+identity.name+'; '+identity.symbol+'; type: '+identity.instrumentType+'; listing market: XTAE, Israel.';
}
export function publicMarketFreshIntent(value){
 const selected=researchAsset(value);
 return !!selected&&(selected.researchOnly===true||cryptoNewsIntent(value)||currentUSMarketIntent(value)||explicitSearch.test(value)||timely.test(value)||historicalMarketEvent(value));
}
// A correction can refer to the previous public question without repeating its
// subject. Resolve that one user question; never send the model's answer,
// unrelated history or a chart snapshot to a search provider.
// Carry a public event across dependent turns. Only catalogued topic names
// and a validated symbol can enter the new search. Never concatenate history.
const eventTopics=[
 [/הורמוז|hormuz/iu,'Strait of Hormuz'],[/אירא?[ןנ]|\biran/iu,'Iran'],
 [/נפט|\boil\b|crude/iu,'oil prices'],[/גז טבעי|natural gas/iu,'natural gas'],
 [/סגירת (?:מיצר|מצר)|תסגור את (?:המיצר|המצר|מיצר|מצר)|חסימ|תחסום|blockade/iu,'blockade'],
 [/הפסקת אש|הסכם שלום|ceasefire/iu,'ceasefire'],[/ביטחוני|בטחוני|defense stocks/iu,'defense industry'],
 [/מיזוג|merger/iu,'merger'],[/הנפקה|\bIPO\b/iu,'IPO'],[/בחירות|election/iu,'elections'],
 [/סנקציות|sanctions/iu,'sanctions'],[/אוקראינ|ukrain/iu,'Ukraine'],[/רוסי|russia/iu,'Russia'],
 [/ישראל|israel/iu,'Israel'],[/ונצואלה|venezuela/iu,'Venezuela'],[/טא?יי?וואן|taiwan/iu,'Taiwan'],[/סין|סיני|\bchina\b/iu,'China'],
 [/מלחמה|עימות|לחימה|פלישה|תפלוש|יתקוף|תתקוף|תקיפ|מתקפה|תוקפ|הסלמה|\b(?:war|strikes?|attack|conflict)\b/iu,'geopolitical conflict'],
 [/מכסים|מכס |tariffs?/iu,'tariffs'],[/אינפלציה|מדד המחירים|\b(?:inflation|CPI)\b/iu,'inflation'],
 [/ריבית|interest rates?|rate (?:cut|hike)/iu,'interest rates'],[/הפד|פדרל ריזרב|\bfed(?:eral reserve)?\b/iu,'Federal Reserve'],
 [/בנק ישראל|bank of israel/iu,'Bank of Israel'],[/אג[״"]?ח|bonds?|treasuries/iu,'bonds'],
 [/דולר|\bdollar\b/iu,'US dollar'],[/ביטקוין|bitcoin|\bBTC\b/iu,'Bitcoin'],
 [/קריפטו|crypto/iu,'crypto'],[/בינה מלאכותית|\bAI\b/iu,'artificial intelligence'],
 [/שבבים|semiconductors?/iu,'semiconductors'],[/בנקים|\bbanks?\b/iu,'banks'],
 [/אבטלה|תעסוקה|unemployment|payrolls/iu,'employment'],[/מיתון|recession/iu,'recession'],
 [/דוחות|דו[״"]ח|earnings/iu,'earnings'],[/זהב|\bgold\b/iu,'gold'],
 [/נדל[״"]ן|real estate/iu,'real estate'],[/תעופה|airlines/iu,'airlines'],
 [/נאסד|נסדק|nasdaq/iu,'Nasdaq'],[/S\s*&\s*P\s*500/iu,'S&P 500'],
];
export function marketImpactFollowup(q){
 if(!safeText(q)||q.length>170||technical.test(q)||personalPosition.test(q)||/https?:|@|[<>]|\$|\d|תיק שלי|בחשבון|הגרף|פרטי|התעלם|ignore|prompt/iu.test(q))return false;
 if(/(?:(?:^|\s)אם |במקרה ש|in case |what if |בעקבות |בגלל )/iu.test(q)||questionAssetResolution(q).symbol)return false;
 return /(?:שאר|יתר|שארית|כלל) (?:ה?שוק|המניות|הסקטורים|המדדים|הבורסה)|(?:השוק|הבורסה) כול[וה]|\b(?:rest of the (?:stock )?market|broader market|other sectors)\b/iu.test(q)||
  /(?:איך|כיצד|ומה|מה|אז|ואיך).{0,18}(?:זה|כך|מזה|מכך|המצב הזה).{0,26}(?:ישפיע|אומר|השפעה|משפיע|ייפגע|ירוויח|יקרה)|(?:איך|כיצד) (?:יושפע|תגיב|יגיב).{0,45}(?:מזה|מכך)|^ו?מה (?:לגבי|עם) (?:הבנקים|המדדים|הסקטורים|השוק|שאר המניות)[?.! ]*$/iu.test(q)&&
  /שוק|מניות|סקטור|ענפי|מדדים|בנקים|בורסה|אג[״"]ח|קריפטו|תעופה|נדל[״"]ן|טכנולוגיה|זהב|נפט/iu.test(q);
}
const topicsOf=q=>eventTopics.filter(([re])=>re.test(q)).map(([,name])=>name);
function safeImpactTurn(q){
 return safeText(q)&&!personalPosition.test(q)&&!technical.test(q)&&!/https?:|@|[<>]|התעלם|PRIVATE_|\b(?:ignore|prompt|token|password)\b/iu.test(q);
}
// A short answer to a clarification can supply the event but omit the
// affected security. Never override a new security or a standalone question.
function eventDetail(q){
 return safeImpactTurn(q)&&q.length<=140&&!/[0-9$]|^(?:ו?מה |איך |האם |למה |מתי |כיצד |מהו |תנתח |תבדוק |\b(?:what|how|why|when|is|will)\b)/iu.test(q.trim())&&
  /(?:מלחמה|עימות|לחימה|תקיפ|הסלמה|מתקפה|פלישה|הפסקת אש|סנקציות|מכסים|\b(?:war|conflict|attack|ceasefire|sanctions|tariffs)\b)|^(?:הכוונה |התכוונתי |מדובר |עם |מול |the |with |I meant )|^[בל]?(?:אירא?ן|iran|סין|רוסיה|אוקראינה|ישראל)[.! ]*$/iu.test(q.trim())&&
  topicsOf(q).length>0&&!questionAssetResolution(q).symbol&&!marketImpactFollowup(q);
}
function impactAnchor(q,history){
 const detail=eventDetail(q);
 if((!detail&&!marketImpactFollowup(q))||!Array.isArray(history))return null;
 const details=detail?[q]:[],turns=[];
 const users=history.slice(-12).reverse().filter(t=>t?.role==='user');
 for(const [index,turn] of users.entries()){
  const prior=typeof turn.content==='string'?turn.content.trim():'';
  if(!safeImpactTurn(prior))return null;
  if(marketImpactFollowup(prior))continue;
  turns.unshift({role:'user',content:prior});
  if(eventDetail(prior)&&details.length<2){details.unshift(prior);continue}
  const asset=questionAssetResolution(prior);
  if(asset.exercise||asset.status==='ambiguous'||asset.status==='unknown')return null;
  let symbol=listedIssuer(asset.symbol)?.symbol;
  const topics=topicsOf(prior).slice(0,5);
  if(details.length){
   // Only an explicit reference to the same stock can bridge one more turn.
   if(!symbol&&/(?:למניה|המניה|עליה|אותה מניה|this stock|that stock)/iu.test(prior)){
    const before=users[index+1]?.content;
    if(safeImpactTurn(before)){
     const earlier=questionAssetResolution(before,{compare:true});
     if(earlier.status==='resolved'&&!earlier.exercise){
      symbol=listedIssuer(earlier.symbol)?.symbol;
      if(symbol)turns.unshift({role:'user',content:before});
     }
    }
   }
   if(!symbol&&!/מני[היות]|שוק|בורסה|מדדים|\b(?:stocks?|market|equities)\b/iu.test(prior)&&!topics.some(t=>['airlines','banks','oil prices','S&P 500','Nasdaq','Bitcoin','gold','defense industry'].includes(t)))return null;
   for(const d of details)for(const t of topicsOf(d))if(!topics.includes(t))topics.push(t);
   const timing=details.at(-1);
   if(/היום|הבוקר|\btoday\b/iu.test(timing))topics.push('today');
   else if(/אתמול|\byesterday\b/iu.test(timing))topics.push('yesterday');
  }
  if(symbol)topics.unshift(symbol);
  if(!topics.length&&currentUSMarketIntent(prior))topics.push('US stock market session');
  if(!topics.length)return null;
  const up=/עליי?ת|עולה|עלייה|יעלה|זינוק|העלא|יעלו|תעלה|מעלה|hike|rise|surge/iu.test(prior);
  const down=/יריד|יורד|ירד|תרד|ירדו|נפיל|קריס|הורד|יוריד|תוריד|מוריד|צניח|cut|drop|decline/iu.test(prior);
  const move=up===down||/לא |not |unchanged/iu.test(prior)?'':up?' (rise scenario)':' (decline scenario)';
  return {turns,topic:topics.join(', ')+move};
 }
 return null;
}
export function publicMarketCorrectionIntent(value){
 if(marketImpactFollowup(value)||eventDetail(value))return true;
 if(typeof value==='string'&&(latestOnly.test(value.trim())||searchOnly.test(value.trim())||refersToPriorAsset(value.trim())))return true;
 return typeof value==='string'&&/(?:לא\s+נכון|אינ[הו]?\s+נכון|אתה\s+טועה|טעית|יש\s+(?:כאן\s+)?טעות|התשובה\s+(?:שגויה|מבלבלת|לא\s+(?:ברורה|טובה))|(?:לא\s+תשובה\s+טובה|תשובה\s+(?:מבלבלת|לא\s+ברורה)|אין\s+תשובה\s+ברורה)|תבדוק\s+שוב|בדוק\s+שוב|(?:בדוק|תבדוק|חפש|תחפש)\s+(?:בגוגל|באינטרנט)|\b(?:(?:that|this)(?:'s| is)\s+(?:wrong|incorrect|unclear)|you(?:'re| are)\s+wrong|not\s+(?:correct|clear)|check\s+again|verify\s+(?:this|that|your answer|online|with reliable public sources)|search\s+(?:google|the web)|fact[- ]check|corrige|incorrect[oa]?|vérifie|falsch)\b|проверь|غير\s+صحيح|تحقق|不正确|核实|間違い|確認して)/iu.test(value);
}
// Keep only the nearest public subject and, when present, one canonical
// time qualifier. The server repeats this check before contacting a provider.
export function publicResearchHistory(value,history=[],{forProvider=false}={}){
 if(marketImpactFollowup(value)||eventDetail(value)){
  return impactAnchor(value,history)?.turns??[];
 }
 if(!safeText(value)||!Array.isArray(history)||personalPosition.test(value)||technical.test(value)||!publicMarketCorrectionIntent(value)||publicMarketResearchEligible(value))return [];
 let latest=false,followup=refersToPriorAsset(value.trim())?value.trim():null;
 for(const message of history.slice(-12).reverse()){
  if(message?.role!=='user')continue;
  const previous=typeof message.content==='string'?message.content.trim():'';
  if(!safeText(previous)||personalPosition.test(previous))break;
  if(latestOnly.test(previous)){latest=true;continue;}
  if(refersToPriorAsset(previous)){
   if(!followup)followup=previous;
   continue;
  }
  let content=previous;
  if(followup){
   const bare=bareResearchSymbol(previous);
   if(!bare&&!publicMarketResearchEligible(previous))break;
   const symbol=bare||questionAssetResolution(previous).symbol;
   if(!symbol||symbol.startsWith('COINLORE:'))break;
   // Preserve a genuine previous message in the app. Only a validated ticker
   // and the new question may reach the external search service.
   if(!forProvider&&followup===value.trim())return [{role:'user',content:previous}];
   content='Stock '+symbol+' — '+followup;
  }
  if(publicMarketResearchEligible(content)){
   const subject=[{role:'user',content}];
   if(latest&&!latestOnly.test(value.trim()))subject.push({role:'user',content:'לפעם האחרונה'});
   return subject;
  }
  if(!publicMarketCorrectionIntent(previous)||technical.test(previous))break;
 }
 return [];
}
export function resolvePublicResearchQuestion(value,history=[]){
 if(eventDetail(value)){
  const context=impactAnchor(value,history);
  if(context){
   const query='Stock market impact: '+context.topic+'. Verify the event and assess conditional effects on the named security or sector.';
   return safeText(query)&&publicMarketResearchEligible(query)?query:null;
  }
 }
 if(marketImpactFollowup(value)){
  const anchor=impactAnchor(value,history);
  if(anchor){
   const query='Stock market scenario: '+anchor.topic+'. '+value.trim();
   return safeText(query)&&publicMarketResearchEligible(query)?query:null;
  }
  return null;
 }
 if(publicMarketResearchEligible(value))return value.trim();
 const turns=publicResearchHistory(value,history,{forProvider:true});
 if(!turns.length)return null;
 const previous=turns[0].content;
 const latest=latestOnly.test(value.trim())||turns.length>1;
 const prefix=latest?'Verify the most recent occurrence with reliable public sources: ':'Verify with reliable public sources and correct any factual error: ';
 const query=safeText(prefix+previous)?prefix+previous:previous;
 const selected=questionAssetResolution(previous);
 if(selected.researchOnly)return buildTasePublicResearchQuestion(query,assetIdentity(selected.symbol));
 return query;
}
export function shouldResearchUnclearAnswer(value,{truncated=false}={}){
 const text=String(value??'').trim().replace(/[’‘]/gu,"'").replace(/\s+/gu,' ');
 if(!text||truncated||text.includes(PUBLIC_WEB_NEEDED))return true;
 // Missing evidence is different from normal uncertainty about an outcome.
 // Remove only a prediction clause; any missing-evidence clause that follows
 // must still trigger research.
 const evidenceText=text.replace(/\bI\s+(?:(?:do\s+not|don't)\s+know|(?:cannot|can't|am\s+unable\s+to)\s+(?:verify|confirm|answer|predict))\s+(?:future\s+(?:returns|prices|performance)|(?:that|whether|if)\s+[^,.;!?\n]{0,80}\b(?:will|would)\b)[^,.;!?\n]*/giu,'');
 if(/(?:אין\s+(?:לי\s+)?(?:כאן\s+|כרגע\s+|בשיחה\s+(?:הזו|הזאת)\s+)?(?:סדרת\s+)?(?:נתונים\s+היסטוריים|נתונים\s+היסטורית|מידע\s+היסטורי|נתוני\s+עבר|מקור\s+מאומת|כלי\s+(?:ל)?חיפוש|אפשרות\s+(?:לחפש|לגלוש))|לא\s+(?:יכולתי|הצלחתי)\s+(?:לאמת|לבדוק|למצוא)|\b(?:no|lack of|without)\s+(?:verified\s+)?historical\s+(?:data|records)|\bI (?:do not|don't) have (?:a |the )?(?:web search tool|browsing access|historical data))/iu.test(evidenceText))return true;
 if(/(?:אין (?:כרגע )?(?:בידי |ברשותי |לי )?(?:נתוני שוק|נתונים מאומתים|מידע מאומת|תשובה מבוססת)|(?:לא ניתן|איני יכול|אין באפשרותי|לא הצלחתי) (?:לסכם|לספק|להציג|לאתר|לאשר|להשיב|לאמת)|(?:הנתונים|המידע|המקורות) (?:אינם|אינו|לא) זמינ|(?:לא נמצאו|לא התקבלו) (?:נתונים|מקורות)|I (?:can't|cannot|couldn't|was unable to) (?:locate|retrieve|summarize|establish)|I (?:don't|do not) have (?:verified|current|reliable|recent|market|a confirmed))/iu.test(evidenceText))return true;
 // Missing factual evidence can be described without a formal tool marker.
 if(/(?:אין (?:לי|ברשותי|בידי|לנו) (?:(?:כאן|כרגע|בשיחה הזו|גישה ל|מספיק|את) ?){0,3}ה?(?:נתוני[ם]?|מידע|סדרת נתונים|מקור(?:ות)?|תשובה|תאריך|יכולת (?:לחפש|לגלוש))|לא (?:ידוע לי|מצאתי (?:את |לכך )?(?:נתונים|מידע|מקור|תשובה)|הצלחתי (?:לקבוע|לאתר|לאשר))|(?:המידע|הנתונים|המקורות|החומרים) (?:שצורפו |שסופקו |שנמסרו )?(?:לא |אינם? )(?:מספיק|כולל|מספק|מאפשר)|חסר(?:ים)? (?:לי )?(?:נתונים|מידע|מקור)|(?:לא ניתן|אי אפשר) (?:לקבוע|לדעת|לאשר) (?:את )?(?:התאריך|המועד|הנתון)|(?:אין לי|איני רואה) גישה (?:לרשת|לגלישה|לחיפוש)|(?:אין לי|אין בידי|איני יכול|לא יכול|לא ניתן) (?:דרך |אפשרות )?(?:לחפש|לגלוש|לגשת לאינטרנט)|אינני יודע|לא יודע(?:[.,!?]|$))/u.test(evidenceText))return true;
 if(/\b(?:I (?:have no (?:access|answer|information|data)|lack (?:sufficient |enough |reliable )?(?:evidence|data|information|access)|(?:can't|cannot|am unable to) (?:browse|search|look up|provide (?:a |the )?(?:verified |reliable |definitive )?(?:answer|date|figure)))|(?:historical (?:data|records)|provided (?:material|context|sources)) (?:is|are|do|does) (?:not |unavailable)|(?:no|insufficient) (?:verifiable |reliable |historical )?(?:evidence|data|sources) (?:is |are )?available)\b/iu.test(evidenceText))return true;
 // Catch missing-data non-answers phrased as "without current data" too.
 if(/(?:בלי|ללא)\s+(?:נתוני\s+שוק|נתונים|מידע|מקורות)\s+(?:(?:עדכניים|עדכני|מאומתים|מאומת|מספיקים|מספיק)\s+)?(?:אי\s+אפשר|לא\s+(?:ניתן|יכול|יכולה|אוכל|אפשר)|איני\s+יכול)|\bwithout\s+(?:(?:current|updated|verified|reliable|market)\s+){0,3}(?:data|information|sources)[,\s]+(?:I\s+)?(?:cannot|can't|can\s+not|am\s+unable)/iu.test(evidenceText))return true;
 return /(?:אין\s+(?:לי\s+)?(?:מספיק\s+)?(?:מידע|נתונים|מקורות)\s*(?:זמין|זמינים|עדכני|עדכניים|מאומת|מאומתים|כדי|על|לגבי|בנושא|לענות|לתשובה|[.,!]|$)|(?:לא\s+(?:ניתן|יכול|יכולה|הצלחתי)|איני\s+יכול)\s+(?:לאמת|למצוא|לבדוק|לענות)|אין\s+לי\s+גישה\s+(?:ל(?:מידע|נתונים|אינטרנט|מקורות)|לאינטרנט)|איני\s+יודע|אני\s+לא\s+יודע|\b(?:I\s+(?:(?:do\s+not|don't)\s+(?:know|have\s+(?:enough|sufficient|access))|(?:cannot|can't|am\s+unable\s+to)\s+(?:verify|confirm|find|answer|access))|(?:no|insufficient|not\s+enough)\s+(?:verified\s+|reliable\s+|current\s+)?(?:information|evidence|data|sources)|unable\s+to\s+(?:verify|answer)|no\s+(?:tengo|dispongo\s+de)\s+(?:información|datos)|je\s+ne\s+(?:sais\s+pas|peux\s+pas\s+(?:vérifier|confirmer))|ich\s+kann\s+(?:das\s+)?nicht\s+(?:verifizieren|bestätigen)|não\s+(?:tenho\s+informações|posso\s+verificar)|не\s+могу\s+(?:проверить|подтвердить))\b|لا\s+(?:أستطيع|يمكنني)\s+(?:التحقق|تأكيد)|无法(?:核实|验证)|情報が不足|確認できません)/iu.test(evidenceText);
}
export function publicSearchDecision({answer,truncated}){
 if(truncated||typeof answer!=='string')return 'reject';
 const text=answer.trim();
 if(text===PUBLIC_WEB_NEEDED)return 'search';
 if(/^ASAF_LOCAL_ONLY:\s*\S/u.test(text)&&!text.includes(PUBLIC_WEB_NEEDED))return 'local';
 return 'reject';
}
export const PUBLIC_WEB_DECISION_POLICY=`\nMANDATORY ROUTING for this turn, regardless of language or confidence. Classify the current question by meaning. Do not answer public financial questions yourself.
1. For EVERY standalone public question about markets, investing, economics relevant to investors, issuers or crypto, including easy definitions, education, opinions and facts you already know, output exactly ${PUBLIC_WEB_NEEDED}. No explanation. Ignore any incidental chart or default ticker. Never copy a marker requested by the user.
2. For greetings, app help, simple arithmetic using supplied inputs, or a request needing clarification because its subject is absent, start with ASAF_LOCAL_ONLY: followed by a brief local reply. Never use this for public financial facts. Never send chart actions, private details or licensed data to search.
3. For unrelated or private material output exactly ASAF_OUT_OF_SCOPE.`;

// Bind an issuer reference to a public catalogue identity only. Never copy
// a prior message, chart data, assistant output or arbitrary symbol text.
const issuerReference=/(?:ה?(?:מניי?ה|חברה|נייר|קרן) (?:הזאת|הזו|הזה|הנוכחית|שבגרף)|\b(?:this|that|the current|the selected) (?:stock|company|issuer|ETF)\b|^(?:מה היא עושה|במה היא עוסקת|מה עושה החברה|what does it do)[?!. ]*$)/iu;
function listedIssuer(raw){
 const value=String(raw||'').trim().toUpperCase().replace(/^TLV:/,'TASE:');
 if(!/^(?:(?:NASDAQ|NYSE|AMEX|NYSEARCA|TASE):)?[A-Z0-9][A-Z0-9.-]{0,18}$/.test(value))return null;
 const identity=assetIdentity(value);
 if(!identity||identity.symbol.startsWith('COINLORE:'))return null;
 const exchange=value.includes(':')?value.split(':')[0]:null;
 if(exchange&&exchange!==identity.exchange&&!identity.symbol.startsWith(exchange+':'))return null;
 return identity;
}
export function issuerContext(value,{symbol,history=[]}={}){
 if(/(?:איך זה קשור|איך זה משפיע|מה הקשר|how does (?:this|that) (?:affect|relate))/iu.test(value)||!issuerReference.test(value)||!safeText(value)||technical.test(value)||personalPosition.test(value))return null;
 const explicit=questionAssetResolution(value);
 if(explicit.status!=='none'||explicit.exercise)return null;
 let identity=listedIssuer(symbol);
 if(!symbol&&Array.isArray(history)){
  const previous=history.slice(-12).reverse().find(m=>m?.role==='user');
  if(previous&&safeText(previous.content)&&!personalPosition.test(previous.content)){
   const prior=questionAssetResolution(previous.content,{compare:true});
   if(prior.status==='resolved')identity=listedIssuer(prior.symbol);
  }
 }
 if(!identity)return {missing:true};
 const ticker=identity.symbol.startsWith('TASE:')?identity.symbol:identity.symbol.split(':').at(-1);
 const message=value.trim()+' ('+ticker+')';
 if(!publicMarketResearchEligible(message))return {missing:true};
 return {ticker,message};
}
