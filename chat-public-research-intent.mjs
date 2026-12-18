import {cryptoNewsIntent} from './chat-crypto-news-intent.mjs';
import {currentUSMarketIntent} from './chat-market-intent.mjs';
import {questionAsset,questionAssetResolution} from './chat-asset-intent.mjs';
import {parseChartCommand} from './chat-chart-actions.mjs';
import {requestsChartAnalysis} from './chart-analysis-request.mjs';

export const PUBLIC_WEB_NEEDED='ASAF_NEEDS_PUBLIC_WEB';
const sensitive=/(?:https?:\/\/|[\p{L}\p{N}_.+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}|\b(?:sk-|AKIA)[\w-]{10}|\b(?:password|secret|bearer|api[ _-]?key|account number|my portfolio|my holdings|my brokerage)\b|סיסמ[ההת]|התיק שלי|החשבון שלי|תיק ההשקעות שלי|כמה (?:עולה|שווה|נסחר)|מחיר (?:חי|עדכני|נוכחי|עכשיו|זמן אמת)|\b(?:share price|stock price|current price|live price|price quote|trade for me|submit an order)\b|(?:\+?\d[ ().-]*){8,})/iu;
const technical=/(?:פיבונאצ|נר (?:ה?שבועי|ה?יומי|היפוך)|תעלת המחיר|טווח הדשדוש|רמת הפריצה|פריצה ומחזור|אם המחזור חלש|נפח (?:חלקי|נמדד)|שיא (?:של )?\d+ (?:ה?ימים|נרות)|מחזור חריג|פריצת שווא|קו הצוואר|בולינגר|קו שיאים|תחתית כפולה|כוס וידית|פער המחיר|\b(?:ADX|OBV|RSI|ATR|MACD|VWAP|EMA|SMA)\s*\d*\b|\bMA\s*\d+\b|גרף|נרות|סטופ|נקודת כניסה|מחיר יעד|תמיכ(?:ה|ות)|התנגדו(?:ת|יות)|שינוי באחוזים|(?:מה|כמה) (?:ה[ -]?)?(?:RSI|ATR|VWAP|MACD) (?:של|ב)|\b(?:chart|candles?|ohlcv|price target|stop.loss|entry level|trade setup|support and resistance|percentage changes|RSI of|ATR of|VWAP of|MACD of)\b)/iu;
const finance=/(?:\b(?:financial markets?|stock markets?|stocks?|equities|securities|earnings|filings?|revenue|SEC|FOMC|Fed|CPI|inflation|GDP|bonds?|treasur(?:y|ies)|interest rates?|central bank|ETFs?|mutual funds?|crypto(?:currency)?|bitcoin|ethereum|forex|invest(?:ment|ing)|short interest|ATR|RSI|VWAP|MACD|dividends?|split-adjusted)\b|שוק ההון|שוק המניות|(?:מה (?:קרה|קורה|המצב) בשוק|מה מצב השוק)|שוק הקריפטו|מני(?:יה|ה|ות)|קריפטו|ביטקוין|אתריום|דוחות?|דו[״"׳']ח|רווח למניה|אינפלציה|הפד|ריבית|אג[״"׳']?ח|א(?:י)?גר(?:ת|ות) חוב|קרן סל|דיבידנד|מסחר|bolsa de valores|mercados financieros|marché boursier|Aktienmarkt|mercado de ações|фондов(?:ый|ого) рын|سوق الأسهم|股市|株式市場)/iu;
const timely=/(?:לאחרונה|נכון לעכשיו|כרגע|ברבעון (?:הבא|החולף)|יום האקס הבא|מתי .{0,50}(?:מדווח|תדווח|תפרסם)|(?:תחזית|הנחיות).{0,40}לשנת 20[0-9]{2}|\b(?:today|yesterday|latest|recent(?:ly)?|breaking|right now|this (?:week|month|quarter)|what happened|what caused|why (?:did|is|are|has|have)|just announced)\b|מה (?:קרה|קורה|חדש)|למה (?:.{0,55})(?:ירד|קרס|קורס|זינק|עלה|נפל|צנח|עולה)|היום|אתמול|העדכני|האחרו|השבוע|החודש|פרסם עכשיו|חדשות|dernièr|heute|noticias|últim[oa]|сегодня|اليوم|今日|今天)/iu;
const isIndicatorDefinition=value=>/^(?:what is|define|מה זה|מהו)\s+(?:the\s+)?(?:ADX|OBV|RSI|ATR|MACD|VWAP|EMA|SMA)\s*[?.!]?$/iu.test(value.trim());
export function publicMarketResearchEligible(value){
 if(typeof value==='string'&&value.length<=1600&&questionAssetResolution(value).exercise)return false;
 if(typeof value!=='string'||!value.trim()||value.length>500||sensitive.test(value)||(technical.test(value)&&!isIndicatorDefinition(value)))return false;
 const selected=questionAssetResolution(value);
 if(selected.researchOnly)return !/(?:הוסף|תוסיף|סמן|תסמן|צייר|תצייר|\b(?:draw|plot|add|MA\s*\d|SMA\s*\d|EMA\s*\d)\b)/iu.test(value);
 const command=parseChartCommand(value);
 // A request to verify a filing can look like a chart's select-symbol command.
 const verifyFiling=publicMarketCorrectionIntent(value)&&/(?:דוח(?:ות)?|דו[״"׳']ח|earnings|filings?)/iu.test(value)&&command?.actions?.every(a=>a.type==='symbol');
 if((command?.actions?.length&&!verifyFiling)||requestsChartAnalysis(value,{command}))return false;
 return finance.test(value)||!!questionAsset(value)||currentUSMarketIntent(value)||cryptoNewsIntent(value);
}
// Construct the hosted query from catalog facts and fixed public intents only.
export function buildTasePublicResearchQuestion(value,identity){
 if(!identity||identity.market!=='IL'||!/^TASE:[A-Z0-9.-]+$/.test(identity.symbol)||!publicMarketResearchEligible(value))return null;
 const intent=/(?:(?:תוצאות|דוחות?|דו[״"׳']ח)|\b(?:earnings|filings?|financial results|revenue)\b)/iu.test(value)?'Find issuer filings and financial results':
  /(?:דיבידנד|\bdividends?\b)/iu.test(value)?'Find issuer announcements about dividends':
  /(?:חדשות|מה (?:קרה|חדש)|למה|\b(?:news|what happened|why)\b)/iu.test(value)?'Find dated company news and material announcements':
  'Give a concise issuer overview and recent material announcements';
 const period=value.match(/\bQ([1-4])\s+(20[0-9]{2})\b/i);
 const date=value.match(/\b(20[0-9]{2})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])\b/);
 const validDate=date&&new Date(date[0]+'T00:00:00Z').toISOString().slice(0,10)===date[0];
 return intent+(period?' for Q'+period[1]+' '+period[2]:validDate?' on '+date[0]:'')+
  '. Security identity: '+identity.name+'; '+identity.symbol+'; type: '+identity.instrumentType+'; listing market: XTAE, Israel.';
}
export function publicMarketFreshIntent(value){
 return publicMarketResearchEligible(value)&&(questionAssetResolution(value).researchOnly===true||cryptoNewsIntent(value)||currentUSMarketIntent(value)||timely.test(value));
}
// A correction can refer to the previous public question without repeating its
// subject. Resolve that one user question; never send the model's answer,
// unrelated history or a chart snapshot to a search provider.
export function publicMarketCorrectionIntent(value){
 return typeof value==='string'&&/(?:לא\s+נכון|אינ[הו]?\s+נכון|אתה\s+טועה|טעית|יש\s+(?:כאן\s+)?טעות|התשובה\s+(?:שגויה|מבלבלת|לא\s+(?:ברורה|טובה))|(?:לא\s+תשובה\s+טובה|תשובה\s+(?:מבלבלת|לא\s+ברורה)|אין\s+תשובה\s+ברורה)|תבדוק\s+שוב|בדוק\s+שוב|(?:בדוק|תבדוק|חפש|תחפש)\s+(?:בגוגל|באינטרנט)|\b(?:(?:that|this)(?:'s| is)\s+(?:wrong|incorrect|unclear)|you(?:'re| are)\s+wrong|not\s+(?:correct|clear)|check\s+again|verify\s+(?:this|that|your answer|online|with reliable public sources)|search\s+(?:google|the web)|fact[- ]check|corrige|incorrect[oa]?|vérifie|falsch)\b|проверь|غير\s+صحيح|تحقق|不正确|核实|間違い|確認して)/iu.test(value);
}
export function resolvePublicResearchQuestion(value,history=[]){
 if(typeof value!=='string'||!value.trim()||value.length>500||sensitive.test(value)||(technical.test(value)&&!isIndicatorDefinition(value)))return null;
 if(publicMarketResearchEligible(value))return value.trim();
 if(!publicMarketCorrectionIntent(value)||!Array.isArray(history))return null;
 for(const message of history.slice(-12).reverse()){
  if(message?.role!=='user')continue;
  const previous=typeof message.content==='string'?message.content.trim():'';
  if(publicMarketResearchEligible(previous)){
   const query='Verify with reliable public sources and correct any factual error: '+previous;
   // Hosted research retains its existing character and UTF-8 byte budgets.
   return query.length<=500&&new TextEncoder().encode(query).length<=1200?query:previous;
  }
  // Repeated corrections can still refer to the same subject. Any different
  // ineligible turn (private information, chart levels, another task) ends it.
  if(!publicMarketCorrectionIntent(previous)||sensitive.test(previous)||technical.test(previous))return null;
 }
 return null;
}
export function shouldResearchUnclearAnswer(value,{truncated=false}={}){
 const text=String(value??'').trim();
 if(!text||truncated||text.includes(PUBLIC_WEB_NEEDED))return true;
 // Missing evidence is different from normal uncertainty about an outcome.
 // Remove only a prediction clause; any missing-evidence clause that follows
 // must still trigger research.
 const evidenceText=text.replace(/\bI\s+(?:(?:do\s+not|don't)\s+know|(?:cannot|can't|am\s+unable\s+to)\s+(?:verify|confirm|answer|predict))\s+(?:future\s+(?:returns|prices|performance)|(?:that|whether|if)\s+[^,.;!?\n]{0,80}\b(?:will|would)\b)[^,.;!?\n]*/giu,'');
 // Catch missing-data non-answers phrased as "without current data" too.
 if(/(?:בלי|ללא)\s+(?:נתוני\s+שוק|נתונים|מידע|מקורות)\s+(?:(?:עדכניים|עדכני|מאומתים|מאומת|מספיקים|מספיק)\s+)?(?:אי\s+אפשר|לא\s+(?:ניתן|יכול|יכולה|אוכל|אפשר)|איני\s+יכול)|\bwithout\s+(?:(?:current|updated|verified|reliable|market)\s+){0,3}(?:data|information|sources)[,\s]+(?:I\s+)?(?:cannot|can't|can\s+not|am\s+unable)/iu.test(evidenceText))return true;
 return /(?:אין\s+(?:לי\s+)?(?:מספיק\s+)?(?:מידע|נתונים|מקורות)\s*(?:זמין|זמינים|עדכני|עדכניים|מאומת|מאומתים|כדי|על|לגבי|בנושא|לענות|לתשובה|[.,!]|$)|(?:לא\s+(?:ניתן|יכול|יכולה|הצלחתי)|איני\s+יכול)\s+(?:לאמת|למצוא|לבדוק|לענות)|אין\s+לי\s+גישה\s+(?:ל(?:מידע|נתונים|אינטרנט|מקורות)|לאינטרנט)|איני\s+יודע|אני\s+לא\s+יודע|\b(?:I\s+(?:(?:do\s+not|don't)\s+(?:know|have\s+(?:enough|sufficient|access))|(?:cannot|can't|am\s+unable\s+to)\s+(?:verify|confirm|find|answer|access))|(?:no|insufficient|not\s+enough)\s+(?:verified\s+|reliable\s+|current\s+)?(?:information|evidence|data|sources)|unable\s+to\s+(?:verify|answer)|no\s+(?:tengo|dispongo\s+de)\s+(?:información|datos)|je\s+ne\s+(?:sais\s+pas|peux\s+pas\s+(?:vérifier|confirmer))|ich\s+kann\s+(?:das\s+)?nicht\s+(?:verifizieren|bestätigen)|não\s+(?:tenho\s+informações|posso\s+verificar)|не\s+могу\s+(?:проверить|подтвердить))\b|لا\s+(?:أستطيع|يمكنني)\s+(?:التحقق|تأكيد)|无法(?:核实|验证)|情報が不足|確認できません)/iu.test(evidenceText);
}
export const PUBLIC_WEB_DECISION_POLICY='\nIf a public financial or crypto question cannot be answered reliably with the supplied evidence and stable general knowledge, return exactly '+PUBLIC_WEB_NEEDED+' with no quotes, tools or explanation. Use that signal instead of guessing, filling gaps with stale memory, or giving a vague non-answer. This is not for chart actions, unavailable licensed prices, personal information or off-topic requests. If the evidence suffices, answer normally. Ordinary uncertainty about future returns is not missing factual evidence. Never claim to have searched.';

