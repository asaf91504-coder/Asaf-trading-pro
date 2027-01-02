import {eventStockMention,historicalMarketEvent,marketIndexMention,issuerFollowup} from './chat-market-events.mjs';
import {financeExercise} from './finance-exercise.mjs';
import {assets,assetIdentity,resolveAssetQuery} from './asset-search.mjs';
import {chartCompanyAliases} from './chat-chart-actions.mjs';
import {isLearningQuestion} from './chat-request-intent.mjs';

const ignored=new Set(['AI','ATR','RSI','MACD','ADX','OBV','VWAP','USD','EOD','ETF','IPO','CEO','MA20','MA150','LONG','SHORT','BUY','SELL','AND','THE','FOR','IT','ON','AT','ALL','I','A','AN','IS','ARE','AS','IN','TO','OR','DO','CAN','BE','STOCK','STOCKS','WITH']);
const known=new Map();
for(const a of assets){const key=a.symbol.split(':').at(-1);if(!known.has(key))known.set(key,a.type==='crypto'?'COINLORE:'+a.symbol:a.symbol);}
const cryptoAliases=new Map([['BTC','COINLORE:BTCUSD'],['ETH','COINLORE:ETHUSD'],['BTCUSD','COINLORE:BTCUSD'],['ETHUSD','COINLORE:ETHUSD']]);
const canonical=s=>s&&!s.includes(':')?(cryptoAliases.get(s.toUpperCase())||s):s?.replace(/^TLV:/u,'TASE:');
const ticker=s=>String(s||'').split(':').at(-1).toUpperCase();
const assetId=value=>{const s=canonical(String(value||'').toUpperCase());return (s.startsWith('COINLORE:')?'crypto:':s.startsWith('TASE:')?'stock:IL:':'stock:US:')+ticker(s)};
export const sameChatAsset=(a,b)=>!!a&&!!b&&assetId(a)===assetId(b);
// Navigation identities only; market availability and prices are still checked
// by the existing authenticated server feed. No fuzzy spelling guesses.
const genericNames=new Set(['holdings','technology','technologies','global','financial','bank','group','capital','international','strategy','block','unity','market','markets','stock','stocks','income','news','nasdaq','nyse','tel aviv stock exchange','realty','health','energy','target']);
const companySuffix=/(?:\s+(?:INC|CORP|CORPORATION|LTD|PLC|HOLDINGS|HOLDING|COMPANY|CO|CLASS [A-Z]|ORD|ORS|REIT))\.?$/iu;
const nameSymbols=new Map();
const nameKey=value=>value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function addName(name,symbol,priority=2){
 const text=nameKey(name);
 if(text.length<(priority===3&&/[\u0590-\u05ff]/u.test(text)?2:priority===3?3:4)||genericNames.has(text)||text==='טכנולוגיה')return;
 const existing=nameSymbols.get(text);
 if(!existing||existing.priority<priority)nameSymbols.set(text,{priority,symbols:new Set([symbol])});
 else if(existing.priority===priority)existing.symbols.add(symbol);
}
for(const asset of assets){
 const symbol=asset.type==='crypto'?'COINLORE:'+asset.symbol:asset.symbol;
 let name=asset.name,short;
 do{short=name;name=name.replace(companySuffix,'')}while(name!==short);
 addName(name,symbol);
 addName(asset.name,symbol);
 addName(asset.name.replace(/\b(?:incorporated|inc|corporation|corp|ltd|plc)\.?\b/giu,''),symbol);
 for(const alias of asset.aliases||[]){let cleaned=alias,previous;do{previous=cleaned;cleaned=cleaned.replace(companySuffix,'')}while(cleaned!==previous);addName(cleaned,symbol,/[\u0590-\u05ff]/u.test(alias)?3:2);}
 // Bilingual shortcuts explicitly supply aliases; arbitrary first words
 // never identify a company (Rocket Lab must not become Rocket Pharma).
 if(/[\u0590-\u05ff]/u.test(name)){addName(name.split(/[\u0590-\u05ff]/u)[0],symbol,3);addName(name.split(/\s+/u)[0],symbol,3);}
 for(const alias of asset.name.match(/[\u0590-\u05ff]+/gu)||[])addName(alias,symbol);
}
for(const [symbol,aliases] of chartCompanyAliases)for(const alias of aliases)addName(alias,symbol,3);
// Prefer the primary US listing for the issuer name; explicit METAM is still valid.
for(const alias of ['Meta Platforms','Meta Platforms Inc','המטא','מהמטא'])addName(alias,'NASDAQ:META',3);
const maxNameWords=Math.max(...[...nameSymbols.keys()].map(name=>name.split(' ').length));
function catalogueMentions(text){
 // Venue names such as NASDAQ must not also select Nasdaq Inc (NDAQ).
 const masked=text.replace(/(?:NASDAQ|NYSE|AMEX|NYSEARCA|ARCA|BATS|OTC|IEX|CBOE|TASE|TLV|COINLORE):[A-Z0-9.-]+|\$[A-Z][A-Z0-9.-]*/giu,' ');
 const words=nameKey(masked).split(' '),matches=[];
 for(let start=0;start<words.length;start++)for(let end=start+1;end<=Math.min(words.length,start+maxNameWords);end++){
  const name=words.slice(start,end).join(' '),plain=name.replace(/^(?:של|ו|ב|ל)(?=[\u0590-\u05ff])/u,'');
  // Crypto names take the Hebrew article ("הביטקוין", "על האתריום"). Only a
  // crypto identity may match after removing it, so company names are unchanged.
  const article=name.replace(/^(?:של|ש|ו|ב|ל|כ|מ)?ה(?=[\u0590-\u05ff]{2})/u,''),cryptoEntry=article!==name?nameSymbols.get(article):null;
  const entry=nameSymbols.get(name)||nameSymbols.get(plain)||(cryptoEntry&&[...cryptoEntry.symbols].every(symbol=>symbol.startsWith('COINLORE:'))?cryptoEntry:null),symbols=entry?.symbols;
  if(symbols)matches.push({name,index:start,end,symbols:[...symbols]});
 }
 return matches;
}
const followupAssetRE=/^(?:ו?מה|ואיפה|איפה|ומה לגבי|ומה עם|what|and what|where|and where).{0,100}(?:שלה|שלו|שלהם|הסטופ|התמיכה|ההתנגדות|המגמה|\b(?:its|her|it|stop|support|resistance|trend)\b)/iu;
// A pronoun-only analysis request ("תנתח לי אותה") refers to the asset of the
// latest resolved user turn, so a follow-up keeps that asset and its data source.
const pronounAnalysisRE=/^(?:ו?(?:ת?נתח|תבדוק|בדוק)|(?:and\s+)?(?:analy[sz]e|check))\s+(?:לי\s+|for\s+me\s+)?(?:את\s+)?(?:אותה|אותו|אותם|אותן|זה|זאת|it|this|that)(?:\s+(?:בבקשה|עכשיו|please|now))?\s*[?!.]*$/iu;
const tradeFollowup=text=>!/(?:מה זה|מהו המושג|איך מחשבים|איך לחשב|הגדרה של|מניית|חברת|מניה של|גרף אחר|בגרף (?:הפתוח|הנוכחי)|כניסה לחשבון|כניסה לאתר)/iu.test(text)&&
 !/\b(?!(?:ATR|RSI|MACD|EMA|SMA|MA|USD|FCF|PEG|EPS|PE|P|E|EV|EBITDA)\b)[a-z]{2,8}\b/iu.test(text)&&
 /(?:נקוד[תה] (?:ל)?(?:כניסה|יציאה)|סטופ|יעד (?:ראשון|שני|רווח)|להי?כנס|איפה לצאת|למכור|לקנות|ממוצע(?:ים)?|יחס סיכו|תמיכה|התנגדות|שלה[םן]?|שלו|מחזור|תנודתיות|פריצה|\b(?:ATR|RSI|MACD|EMA|SMA|MA|FCF|PEG|EPS)\d*\b)/iu.test(text);
const followupQuestion=text=>followupAssetRE.test(text)||pronounAnalysisRE.test(text)||tradeFollowup(text);
export function questionAssetResolution(value,{history=[],compare=false}={}){
 if(financeExercise(value))return {status:'none',symbol:null,candidates:[],exercise:true};
 if(compare&&typeof value==="string"&&value.length<=1600){const group=comparisonResolution(value,history);if(group)return group;}
 const input=String(value||'').normalize('NFKC').trim();
 // Do not parse the letters of P/E or common metrics as other issuers.
 // Keep bare, cashtag and explicit exchange symbols available.
 if(input.length>6000)return {status:'none',symbol:null,candidates:[]};
 const eventStock=eventStockMention(input);
 const historical=historicalMarketEvent(input);
 const subjectText=eventStock?.masked??input;
 const noRatios=subjectText.replace(/\bS\s*&\s*P\s*500\b/giu,' מדד ').replace(/(?<![$:\w])(?:P\s*\/\s*(?:E|S|B|FCF)|EV\s*\/\s*(?:EBITDA|EBIT|SALES)|10[-‑– ](?:Q|K)|8[-‑– ]K)(?!\w)/giu,' מדד ');
 const metricContext=/(?:\b(?:meta|facebook)\b|מטא|פייסבוק|מכפיל|תזרים|ממוצע|יחס|הכנסו|רווח|שיעור|שולי|תשואה|שווי|נתוני|תחזית|מרווח|ערך|השוואה ל|מחיר יעד)/iu.test(noRatios);
 const text=metricContext?noRatios.replace(/(?<![$:\w])(?:FCF|PEG|EMA|PB|EPS|PE|DCF|EBITDA|ROE|ROA|ROIC|CAGR)(?!\w)/giu,(token,index)=>/(?:מול|לעומת|מניית|סימול|טיקר|ticker|vs\.?|versus|השווה בין)\s+$/iu.test(noRatios.slice(0,index))?token:' מדד '):noRatios;
 if(!text||text.length>6000||isLearningQuestion(text))return {status:'none',symbol:null,candidates:[]};
 const found=new Map(),pendingNames=[],possibleTickers=[];
 const add=value=>{const s=canonical(value);if(s)found.set(assetId(s),s)};
 if(eventStock)add(eventStock.symbol);
 const bare=text.replace(/^\$/u,'').toUpperCase();
 if(known.has(bare)&&(!ignored.has(bare)||text.startsWith('$')))add(known.get(bare));
 for(const m of text.matchAll(/(?<![\p{L}\p{N}_])(?:NASDAQ|NYSE|AMEX|NYSEARCA|ARCA|BATS|OTC|IEX|CBOE|TASE|TLV|COINLORE):[A-Z][A-Z0-9]{0,9}(?:[.-][A-Z0-9]{1,4})?(?![\p{L}\p{N}_])/giu))add(m[0].toUpperCase());
 for(const m of text.matchAll(/(?<![\p{L}\p{N}_])\$?((?:NASDAQ:|NYSE:|AMEX:|NYSEARCA:|ARCA:|BATS:|OTC:|IEX:|CBOE:|TASE:|TLV:|COINLORE:)?[A-Z][A-Z0-9]{0,9}(?:[.-][A-Z0-9]{1,4})?)(?![\p{L}\p{N}_])/gu)){
  const s=m[1],t=ticker(s);if(ignored.has(t)&&!s.includes(':')&&!m[0].startsWith('$'))continue;
  if(s.includes(':')||m[0].startsWith('$'))add(s.includes(':')?s:known.get(t)||s);else if(known.has(t))possibleTickers.push({token:s,symbol:known.get(t)});
 }
 for(const m of text.matchAll(/(?:על|עם|מניית|מנית|מניה|מנייה|סימול|ת?נתח(?: את)?|\b(?:about|stock|ticker|analy[sz]e)\b)\s+\$?([a-z][a-z0-9.-]{0,13})(?![\p{L}\p{N}_:])/giu)){
  const s=m[1].toUpperCase();if(ignored.has(s))continue;
  if(known.has(s))possibleTickers.push({token:m[1],symbol:known.get(s)});else if(m[1]===s)pendingNames.push(s);
 }
 // Full company names outrank stems contained inside them. Names are only
 // considered in an asset question, so ordinary prose is not a ticker list.
 const namedContext=/הכנסות|תקציב|תזרים|משתמשים|(?:^|\s)(?:ו?[בלמה]?ה?מטא|meta|facebook|פייסבוק|btc|eth)(?=$|[\s?!.,])|מה (?:דעתך|אתה חושב|קורה)|ו?מה (?:עם|לגבי)|מני(?:ה|יה|ית|ת)|נתח|תנתח|דוח|דו[״"׳']ח|הודיע|חדשות|סטופ|כניסה|תמיכ|התנגד|מגמה|גרף|\b(?:entry|stop|support|resistance|chart|trend|about|analy[sz]e|stock|shares?|earnings|report|announcement|think|opinion|outlook|take)\b/iu.test(text);
 const matches=historical||namedContext||text.split(/\s+/u).length<=3?catalogueMentions(text):[];
 for(const match of matches){
  if(matches.some(other=>other!==match&&other.index<=match.index&&other.end>=match.end&&other.name.length>match.name.length))continue;
  // Explicit venues win over the catalogue's unqualified version.
  for(const symbol of match.symbols)if(![...found.values()].some(s=>sameChatAsset(s,symbol)))add(symbol);
 }
 for(const {token,symbol} of possibleTickers)if(!matches.some(match=>match.name.split(' ').includes(token.toLowerCase())&&match.name!==token.toLowerCase()))add(symbol);
 for(const symbol of pendingNames)if(!matches.some(match=>match.name.split(' ').includes(symbol.toLowerCase())))add(symbol);
 let needsSeries=false;
 const bondRequest=/(?:אג[״"']?ח|\bbonds?\b)/iu.test(text);
 if(bondRequest){for(const [id,symbol] of [...found]){const issuer=assetIdentity(symbol);if(issuer?.market!=='IL'||issuer.type==='bond')continue;const prefix=nameKey(issuer.name);const bonds=assets.filter(a=>a.type==='bond'&&nameKey(a.name).startsWith(prefix));if(bonds.length){needsSeries=true;found.delete(id);for(const bond of bonds)add(bond.symbol);}}}
 const israelHint=/(?:בישראל|ישראלית|ישראליות|בתל[־ -]אביב|בורסת תל[־ -]אביב|\b(?:Israel|Israeli|Tel Aviv|TASE|TLV)\b)/iu.test(text);
 const usHint=/(?:בארה[״"']?ב|אמריקאי|אמריקאית|\b(?:NASDAQ|NYSE|US|U\.S\.)\b)/iu.test(text);
 if(found.size>1&&israelHint!==usHint&&[...found.values()].some(symbol=>symbol.startsWith('TASE:')===israelHint))for(const [id,symbol] of found)if((symbol.startsWith('TASE:'))!==israelHint)found.delete(id);
 const candidates=[...found.values()].map(symbol=>({symbol,name:assetIdentity(symbol)?.name||ticker(symbol)}));
 if(needsSeries)return {status:'ambiguous',symbol:null,candidates:candidates.slice(0,8)};
 if(found.size===1){const symbol=candidates[0].symbol,identity=assetIdentity(symbol);if(symbol.startsWith('TASE:')&&!identity)return {status:'unknown',symbol:null,candidates:[]};return {status:'resolved',symbol,candidates,...(identity?.researchOnly?{researchOnly:true,market:identity.market}: {})};}
 if(found.size>1)return {status:'ambiguous',symbol:null,candidates:candidates.slice(0,8)};
 // Public reports and market moves use the isolated public history resolver.
 if(issuerFollowup(input)||/\b(?:rest of the (?:stock )?market|broader market|other sectors)\b/iu.test(input))return {status:'none',symbol:null,candidates:[]};
 if(followupQuestion(input)&&Array.isArray(history)){
  for(const turn of history.slice(-40).reverse()){
   if(turn?.role!=='user'||typeof turn.content!=='string')continue;
   const prior=questionAssetResolution(turn.content);
   if(prior.status==='resolved')return {...prior,followup:true};
   if(prior.status!=='none'||!followupQuestion(turn.content))break;
  }
 }
 const namedRequest=/^(?:מה (?:דעתך|אתה חושב) על|ו?מה (?:עם|לגבי)|(?:ת?נתח)(?: את)?(?: מניית)?|what (?:do you think|is your (?:opinion|take)) (?:of|about)|what about|analy[sz]e(?: the stock)?|stock)\s+([^?!,;]+)[?!.,;]*$/iu.exec(text);
 const subject=namedRequest?.[1]?.trim();
 if(subject&&!marketIndexMention(subject)&&!/^(?:ה?שוק|ה?מניה|ה?גרף|ה?מדד|ה?מניות|לי|אותה|אותו|אותם|ה?מגמה|ה?נרות|ה?מחזור|ה?תמיכה|ה?התנגדות|ה?סטופ|ה?תבנית|ה?תנודתיות|היום|זה|זהב|כסף|לונג|שורט|ה?ריבית|ה?אינפלציה|ה?כלכלה|ה?אג[״"']?ח|ה?פד|\b(?:the |this |that |current |a |an )?(?:it|me|this|market|stock|chart|index|economy|gold|silver|long|short|inflation|interest rates?|bonds?|fed|trend|volume|momentum|support|resistance|stop|ATR|RSI|MACD|technical analysis)\b)/iu.test(subject)&&!/[\d%]/u.test(subject)&&subject.length<80)return {status:'unknown',symbol:null,candidates:[]};
 return {status:'none',symbol:null,candidates:[]};
}
// Explicit mentions select an identity, never evidence or screening approval.
export function questionAsset(value){return questionAssetResolution(value).symbol}
export const knownChatAsset=value=>!!assetIdentity(canonical(value));
export function chatAssetClarification(resolution,language='he'){
 const copy={
  he:['לאיזו מניה התכוונת? כתוב סימול אחד מהרשימה:','לא הצלחתי לזהות את החברה. כתוב שם חברה מלא או סימול כדי שאנתח את המניה הנכונה.'],
  en:['Which stock did you mean? Enter one ticker from this list:','I could not identify the company. Enter its full name or ticker so I can analyze the correct stock.'],
  es:['¿Qué acción quieres analizar? Escribe un símbolo de esta lista:','No pude identificar la empresa. Escribe su nombre completo o símbolo.'],
  fr:['Quelle action souhaitez-vous analyser ? Indiquez un symbole de cette liste :',"Je n’ai pas identifié l’entreprise. Indiquez son nom complet ou son symbole."],
  de:['Welche Aktie meinst du? Gib ein Symbol aus dieser Liste ein:','Das Unternehmen wurde nicht erkannt. Gib den vollständigen Namen oder das Symbol ein.'],
  pt:['Qual ação você quer analisar? Digite um símbolo desta lista:','Não consegui identificar a empresa. Digite o nome completo ou o símbolo.'],
  ru:['Какую акцию вы имеете в виду? Укажите один тикер из списка:','Не удалось определить компанию. Укажите полное название или тикер.'],
  ar:['أي سهم تقصد؟ اكتب رمزًا واحدًا من القائمة:','تعذر تحديد الشركة. اكتب اسمها الكامل أو رمز السهم.'],
  zh:['你指的是哪只股票？请输入列表中的一个代码：','无法识别该公司。请输入公司全名或股票代码。'],
  ja:['どの銘柄ですか？一覧からティッカーを1つ入力してください：','会社を特定できませんでした。正式な会社名またはティッカーを入力してください。']
 }[language]||null;
 const text=copy||['Which stock did you mean? Enter one ticker from this list:','Enter the full company name or ticker.'];
 return resolution.status==='ambiguous'?text[0]+'\n'+resolution.candidates.map(a=>a.symbol+' · '+a.name).join('\n'):text[1];
}

export function chatAssetDataUnavailable(language='he'){
 return ({he:'זיהיתי את הנייר הישראלי. מחקר על נייר הערך זמין בצ׳אט; מחירים, גרפים ורמות כניסה וסטופ דורשים חיבור נתונים לבורסת תל אביב.',en:'This is an Israeli security. Security research is available in chat; prices, charts, entry and stop levels require Tel Aviv market data.',es:'El valor es israelí. Puedes consultar la empresa; los precios, gráficos y niveles requieren datos de Tel Aviv.',fr:'Ce titre est israélien. La recherche sur la société est disponible ; les cours, graphiques et niveaux nécessitent les données de Tel Aviv.',de:'Dies ist ein israelisches Wertpapier. Unternehmensrecherche ist verfügbar; Kurse, Charts und Niveaus benötigen Marktdaten aus Tel Aviv.',pt:'Este é um ativo israelense. A pesquisa da empresa está disponível; preços, gráficos e níveis exigem dados de Tel Aviv.',ru:'Это израильская ценная бумага. Доступна информация о компании; для цен, графиков и уровней нужны данные рынка Тель-Авива.',ar:'هذه ورقة مالية إسرائيلية. يمكنك البحث عن الشركة؛ الأسعار والرسوم ومستويات الدخول والوقف تتطلب بيانات سوق تل أبيب.',zh:'这是以色列证券。可查询公司信息；价格、图表和入场止损价位需要特拉维夫市场数据。',ja:'イスラエルの証券です。企業調査は可能ですが、価格・チャート・売買水準にはテルアビブの市場データが必要です。'})[language]||'Tel Aviv market data is required for prices and charts; company research is available.';
}
// Thresholds use the UI's Hebrew/English notation: comma/space grouping,
// decimal point. Never accept a numeric prefix of a malformed larger amount.
function thresholdNumber(raw){
 let token=raw.trim().replace(/[.,]$/u,'');
 const parts=token.split('.');if(parts.length>2||parts[1]!==undefined&&!/^\d+$/u.test(parts[1]))return null;
 let integer=parts[0];
 const separators=integer.match(/[,\u00a0\u202f ]/gu)||[];
 if(separators.length){
  const kinds=new Set(separators.map(c=>c===','?',':'space'));if(kinds.size!==1)return null;
  const groups=integer.replace(/^\+/u,'').split(kinds.has(',')?',':/[\u00a0\u202f ]/u);
  if(!/^\d{1,3}$/u.test(groups[0])||groups.slice(1).some(g=>!/^\d{3}$/u.test(g)))return null;
  integer=integer.replace(/[,\u00a0\u202f ]/gu,'');
 }
 if(!/^\+?\d+$/u.test(integer))return null;
 const value=Number(integer+(parts[1]!==undefined?'.'+parts[1]:''));return Number.isFinite(value)&&value>=0&&value<=1e15?value:null;
}
const thresholdToken='([+-]?\\d[\\d.,]*(?:[\\u00a0\\u202f ]\\d[\\d.,]*)*)';
const thresholdScales={טריליון:1e12,מיליארד:1e9,מיליון:1e6,אלף:1e3,trillion:1e12,billion:1e9,million:1e6,thousand:1e3,bn:1e9,b:1e9,m:1e6,k:1e3};
function thresholdMatch(text,field,{scale=false}={}){
 const expression=new RegExp('(?:'+field+')[^.!?;]{0,16}?(?:מעל|לפחות|over|above|at least)\\s*\\$?\\s*'+thresholdToken+'\\s*'+(scale?'(טריליון|מיליארד|מיליון|אלף|trillion|billion|million|thousand|bn|[bmk])?':''),'iu');
 const match=text.match(expression);if(!match)return null;
 const value=thresholdNumber(match[1]),tail=text.slice(match.index+match[0].length);
 const attached=/[\p{L}\p{N}_]/u.test(tail[0]||'')&&!/\s$/u.test(match[0]);
 if(value===null||attached&&!/^(?:דולר(?:ים)?|dollars?|USD)(?![\p{L}\p{N}_])/iu.test(tail))return null;
 const result=value*(scale?(thresholdScales[match[2]?.toLowerCase()]||1):1);
 return Number.isFinite(result)&&result<=1e15?result:null;
}
function discoveryExclusions(text){
 const clauses=text.split(/(?:\b(?:excluding|exclude|except|without)\b|לא כולל|למעט|חוץ מ|בלי|ללא)\s+/iu).slice(1);
 const symbols=[];let invalid=false;
 for(const raw of clauses){
 const clause=raw.split(/[.!?;]/u)[0].split(/\s+(?:with|whose|having|עם|במחיר|שווי)\s+/iu)[0];
 if(/^(?:ל|ב)?(?:לונג|שורט|long|short)(?![\p{L}\p{N}_])/iu.test(clause))continue;
 for(const piece of clause.split(/\s*(?:,|\band\b|\bor\b|\sו\s|\sו(?=[\p{L}$]))\s*/iu).filter(Boolean)){
  let symbol=questionAsset(piece.trim());
  if(!symbol){const resolved=resolveAssetQuery(piece.trim());if(resolved&&known.has(ticker(resolved)))symbol=resolved;}
  if(!symbol||symbol.startsWith('COINLORE:')||symbol.startsWith('TASE:')){invalid=true;continue;}
  const selected=ticker(symbol);if(!symbols.includes(selected))symbols.push(selected);
 }
 }
 return {symbols,invalid};
}
export function stockDiscoveryIntent(value){
 if(financeExercise(value))return null;
 const text=String(value||'').normalize('NFKC');
 if(isLearningQuestion(text)||/^(?:הסבר|תסביר|איך|כיצד|מה ההבדל|explain|how to|what is)/iu.test(text))return null;
 if(/(?:^|\s)(?:תן|תתן|תיתן|תביא|תציג|הצג|ת?כתוב|ת?רשום|give|show|write|list)\s+(?:לי\s+|me\s+(?:an?\s+)?|an?\s+)?(?:צ[׳'’]?ק[־\s]*ליסט|checklist|מדריך|הסבר|מאמר|כתבה|סיכום|guide|article|explanation|summary)(?![\p{L}\p{N}_])/iu.test(text))return null;
 // This shared browser/server classifier must route natural requests to the
 // verified scanner, even when no chart is loaded. A missing verb used to
 // send "תרשום לי 2 מניות" to an ungrounded general answer instead.
 const stockNoun=/(?:מניות|מועמדות|סטאפים|מנ(?:י|יי)ה(?![\p{L}\p{N}_])|\b(?:stocks?|candidates?|setups?)\b)/iu.test(text);
 const request=/(?:תן|תתן|תיתן|תביא|מצא|תמצא|חפש|תחפש|אני רוצה|אפשר|(?:ת?רשום|ת?כתוב|תציע|הצע|תמליץ|המלץ|תציג|הצג|מחפש(?:ת|ים)?|צריך|צריכ(?:ה|ים|ות))(?![\p{L}\p{N}_])|\b(?:find|give|show|scan|want|suggest|recommend|list|screen|need|looking\s+for)\b)/iu.test(text);
 const compactRequest=/^\s*(?:בבקשה\s+)?(?:עוד\s+)?(?:\d{1,4}|שתי|שתיים|שלוש|שלושה|ארבע|ארבעה|חמש|חמישה|שש|שישה|שבע|שבעה|שמונה|תשע|תשעה|עשר|עשרה)\s+(?:מניות|מועמדות|סטאפים)(?![\p{L}\p{N}_])/u.test(text);
 // The goal, rather than one particular imperative verb, can request a scan.
 // Named-asset research must keep that asset instead of substituting a list.
 const goal=/(?:לונג|שורט|להשק(?:יע|עה)|לקנות|לרכוש|מומלצות|הזדמנויות|\b(?:long|short|invest(?:ment|ing)?|buy|opportunities)\b)/iu.test(text);
 const bareStock=/^(?:מניות|מניה|stocks?)[?!]?$/iu.test(text);
 const selectionQuestion=/^(?:איזה|אילו|which)\s+(?:מניות|stocks?)/iu.test(text);
 if(!stockNoun||!request&&!compactRequest&&!goal&&!selectionQuestion&&!bareStock)return null;
 if(questionAsset(text)&&!/(?:לא כולל|למעט|חוץ מ|בלי|ללא|\b(?:excluding|exclude|except|without)\b)/iu.test(text))return null;
 const negative=side=>new RegExp('(?:^|[\\s,;])(?:ו?(?:לא|בלי|ללא)|not|no|without)\\s+(?:ל|ב|a |any |for )?(?:'+side+')(?![\\p{L}\\p{N}_])','iu').test(text);
 const noLong=negative('לונג|long'),noShort=negative('שורט|short');
 const long=!noLong&&(/(?:לונג|\blong\b)/iu.test(text)||noShort),short=!noShort&&(/(?:שורט|\bshort\b)/iu.test(text)||noLong);
 const n=text.match(/(?:^|\s)(\d{1,4})\s+(?:מניות|מועמדות|סטאפים|stocks|candidates|setups|stock)/iu);
 const words=[[/שתים[־ -]עשרה|שנים[־ -]עשר|\btwelve\b/iu,12],[/אחת[־ -]עשרה|אחד[־ -]עשר|\beleven\b/iu,11],[/שלוש|שלושה|\bthree\b/iu,3],[/ארבע|ארבעה|\bfour\b/iu,4],[/חמש|חמישה|\bfive\b/iu,5],[/שש|שישה|\bsix\b/iu,6],[/שבע|שבעה|\bseven\b/iu,7],[/שמונה|\beight\b/iu,8],[/תשע|תשעה|\bnine\b/iu,9],[/שתי|שתיים|\btwo\b/iu,2],[/עשר|עשרה|\bten\b/iu,10],[/אחת|אחד|\bone\b/iu,1]];
 const filters={},exclusions=discoveryExclusions(text);
 const cap=thresholdMatch(text,'שווי\\s*שוק|market\\s*cap',{scale:true});if(cap!==null)filters.minMarketCap=cap;
 const price=thresholdMatch(text,'מחיר|price');if(price!==null)filters.minPrice=price;
 const israelScope=/(?:ישראליות|מניות בישראל|בורסת תל[־ -]אביב|\b(?:Israeli|Israel|TASE|Tel Aviv)\b)/iu.test(text);
 const unsupported=israelScope||exclusions.invalid||/(?:\bcrores?\b|\blakhs?\b|\b(?:EUR|GBP|JPY|INR|ILS|euros?|pounds?|yen|rupees?)\b|יורו|אירו|שקלים?|ש״ח|€|£|₹|₪)/iu.test(text)||/(?:RSI|ATR|ADX|MACD|סקטור|sector|פוטנציאל|potential|מחזור|volume|מתחת|below|under|ממוצע|moving average|תבנית|pattern|%)/iu.test(text)||(/שווי\s*שוק|market\s*cap/iu.test(text)&&cap===null)||(/מחיר|price/iu.test(text)&&price===null);
 const single=/(?:מנ(?:י|יי)ה(?![\p{L}\p{N}_])|\bstock\b)/iu.test(text);
 return {side:noLong&&noShort?'invalid':long===short?'any':short?'short':'long',limit:Math.max(1,Math.min(12,n?Number(n[1]):words.find(([re])=>re.test(text))?.[1]||(single?1:3))),...(Object.keys(filters).length?{filters}:{}),...(exclusions.symbols.length?{excludeSymbols:exclusions.symbols}:{}),...(unsupported?{unsupportedCriteria:true}:{}),...(israelScope?{market:'IL'}:{}),...(/(?:עוד|אחרות|אחרים|\b(?:more|other|different|another)\b)/iu.test(text)?{more:true}:{})};
}


// Only an explicit comparison creates a group. A later single-symbol request
// leaves it. Neither an assistant's prose nor UI chart receipts select assets.
function comparisonResolution(text,history){
 const single=questionAssetResolution(text);
 const groupIntent=/(?:השוו|השוה|תשוו|להשוות| או | or |הבדל|מול|לעומת|עדיפ|עדיף|מבין|סיכון|מסוכנ|אפסייד|תמיכ|התנגדו|ממוצע|משתלמ|חזקה יותר|שתיהן|שניהם|לכל אחת|\b(?:compare|versus|vs|difference|both|risk|upside|support|resistance|stronger|better)\b)/iu;
 const explicit=q=>{
  if(!groupIntent.test(q)||/אל (?:תנתח|תשווה)|לא (?:לנתח|להשוות)|\b(?:do not|don't) (?:compare|analy[sz]e)\b|צייר|סמן|הוסף|\b(?:draw|plot)\b/iu.test(q))return null;
  const r=questionAssetResolution(q);
  if(r.status!=='ambiguous'||r.candidates.length<2||r.candidates.length>3)return null;
  const symbols=r.candidates.map(c=>c.symbol);
  if(!symbols.every(s=>knownChatAsset(s)&&!s.startsWith('TASE:')&&!s.startsWith('COINLORE:')))return null;
  return {...r,status:'comparison',symbols};
 };
 if(single.status==='ambiguous')return explicit(text);
 const replacement=q=>/תחליף|החלף|החליפי|replace/iu.test(q)&&/ראשו|שני|שלישי|\b(first|second|third)\b/iu.test(q);
 if(!Array.isArray(history)||(single.symbol&&!replacement(text)))return null;
 const plural=/מהן|מהם|מבינ|לכל מניה|מי עדיפה|מי עדיף|איזו עדיפה|איזו יותר|ביניה|שתיה|שניהם|לכל אחת|לכל אחד|מי יותר|מי פחות|מה לגבי המחזור|ומה לגבי|ומי |^ו?מה עם (?:ה?סיכון|ה?מחזור|ה?ממוצעים)|^ו?ב(?:גרף )?שבועי|\b(?:which one|which is|which has|of them|both|their|what about the|and weekly)\b/iu;
 const singular=/(?:שלה|שלו|אותה|אותו|\bits\b|\bit\b)/iu;
 if(!plural.test(text)&&!singular.test(text)&&!replacement(text))return null;
 let current=null;
 function swap(q,group){
  if(!group)return null;
  const symbol=questionAssetResolution(q).symbol;
  const ordinal=q.match(/(?:תחליף|החלף|החליפי|replace).{0,35}?(ראשו|שני|שלישי|\bfirst\b|\bsecond\b|\bthird\b)/iu)?.[1]||'';
  const index=[/ראשו|\bfirst\b/iu,/שני|\bsecond\b/iu,/שלישי|\bthird\b/iu].findIndex(re=>re.test(ordinal));
  if(!symbol||index<0||index>=group.symbols.length||!knownChatAsset(symbol)||/^(?:TASE|COINLORE):/u.test(symbol)||group.symbols.some(s=>sameChatAsset(s,symbol)))return null;
  const symbols=group.symbols.slice(),removed=symbols[index];
  symbols[index]=symbol;
  return {...group,symbols,candidates:symbols.map(s=>({symbol:s,name:assetIdentity(s)?.name||ticker(s)})),removed,followup:true};
 }
 for(const turn of history.slice(-24)){
  if(turn?.role!=='user'||typeof turn.content!=='string')continue;
  const q=turn.content;
  if(replacement(q)){current=swap(q,current);continue}
  const group=explicit(q);
  if(group)current=group;
  else if(!plural.test(q)||questionAssetResolution(q).symbol)current=null;
 }
 if(replacement(text))return swap(text,current);
 if(!current)return null;
 return plural.test(text)?{...current,followup:true}:{status:'ambiguous',symbol:null,candidates:current.candidates};
}
