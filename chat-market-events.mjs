// Identity only. Never use directory membership as evidence of quote access.
import {usStockDirectory} from './server/us-stock-directory.mjs';
import {assets,assetIdentity} from './asset-search.mjs';

const usSymbols=new Set([...usStockDirectory,...assets.filter(a=>a.market!=='IL'&&a.type==='stock').map(a=>a.symbol.split(':').at(-1))]);
const indexNames=/(?:נא?סד[״"׳']?ק|דאו ג[׳']?ונס|אס אנד פי|סנ[״"׳']?פ\s*500|\b(?:Nasdaq(?:[ -]?(?:100|Composite))?|NDX|IXIC|S\s*&\s*P(?:\s*500)?|SPX|SP500|Dow Jones|DJIA|Russell 2000)\b(?!:))/iu;
export const marketIndexMention=value=>indexNames.test(value);
const pastPeriod=/(?:היסטורי|נתוני עבר|בשנה שעברה|לפני (?:שנה|שנתיים|\d+ (?:שנים|חודשים|ימים))|(?:ב|מ|ל)?(?:שנה|רבעון|חודש) (?:שעבר|הקודם|החולף)|(?:^|[^\p{N}])(?:19|20)\d{2}(?!\d)|\b(?:historical(?:ly)?|history|past (?:year|quarter|decade|\d+ years?)|last (?:year|quarter|month)|\d+ years ago)\b)/iu;
const historicalTime=/(?:מתי|באיזה (?:תאריך|יום|חודש|שנה)|באיזו שנה|פעם (?:האחרונה|ראשונה)|לאחרונה|כמה פעמים|היסטורי|מאז|בשנת|\b(?:when|what date|how (?:often|many times)|last time|historical|history|since|most recent)\b)/iu;
const move=/(?:ירד|יריד|נפל|נפיל|קרס|צנח|על[הת]|זינק|טיפס|שיא|שפל|שוק דוב|שוק שור|תיקון|התאושש|חזר|\b(?:fall|fell|fallen|drop(?:ped)?|decline[ds]?|drawdowns?|slid[es]?|slump(?:ed)?|plunge[ds]?|lost|lose|crash(?:ed)?|gain(?:ed)?|rise|risen|rose|peak|high|low|correction|bear market|bull market|recovery|recover(?:ed)?)\b)/iu;
const event=/(?:הכנסו?ת|רווח(?:י|ים|יות)?|תוצאות|תשוא[תה]|מכירות|הונפק|שווי שוק|תזרים|רכיש[תה]|מיזוג|פירסמ|פורסמ|דיבידנד|פיצול|ספליט|דיווח|דוח(?:ות)?|דו[״"׳']ח|פרסמ|הנפקה|\b(?:revenue|profits?|results|returns?|sales|cash flow|market cap|list(?:ing|ed)|merger|acquisition|earnings|filings?|dividends?|split|ipo|announcement|report(?:ed)?)\b)/iu;
// Periods and requests for history only trigger search after the separate
// financial scope, confidentiality and chart checks in researchAsset.
export const historicalMarketEvent=value=>pastPeriod.test(value)||historicalTime.test(value)&&(move.test(value)||event.test(value));
// Only a bounded, issuer-free question may borrow a symbol from history.
// An explicit new subject or an arbitrary suffix cannot match this grammar.
const followupFact=/^(?:ו?(?:מה|כמה|מתי|איך|למה|מדוע)\s+(?:(?:היה|היו|הייתה|היתה|היא|הוא|החברה|המניה הזאת|המנייה הזו)\s+)?(?:ה?(?:הכנסות|רווח(?:ים)?|דוח(?:ות)?|דו[״"׳']ח|תוצאות|שווי שוק|תשואה|דיבידנד|חדשות)|דיווח[ה]?|פרסמ[ה]?|נפל[ה]?|ירד[ה]?|על[תה]|זינק[ה]?)(?:\s+(?:שלה|שלו|האחרו(?:ן|נה|נים|נות)|הבא|היום|אתמול|לאחרונה|בפעם האחרונה|ב?(?:רבעון|שנה|חודש|שבוע)|שעבר|הקודם|שעברה|החולף|(?:ב[־-]?|בשנת )?(?:19|20)\d{2})){0,5}|(?:when (?:did|will) it (?:last )?report(?: earnings)?|(?:what (?:is|are|was|were)|when (?:is|was)) its (?:latest |last |next )?(?:earnings|dividend|revenue|sales|results|earnings report)|why did it (?:drop|rise|fall))(?: (?:today|yesterday|last quarter|in (?:19|20)\d{2}))?)\s*[?!.]*$/iu;
export const issuerFollowup=value=>followupFact.test(value)&&/(?:שלה|שלו|היא |הוא |המניה הזאת|המנייה הזו|החברה |\bits?\b)/iu.test(value)&&!/\bIT\b/u.test(value);
const publicFact=/(?:באינטרנט|ברשת|חפש בגוגל|חדשות|מה קרה|מה קורה|למה .{0,55}(?:ירד|נפל|עלה|זינק)|\b(?:news|latest|what happened|why did|search online|search the web)\b)/iu;
const listed=/(?<![\p{L}\p{N}_:$.])((?:NASDAQ|NYSE|AMEX|NYSEARCA|ARCA|BATS|OTC|IEX|CBOE|TASE|TLV):|\$)?([a-z][a-z0-9._-]{0,19})(?![\p{L}\p{N}_:])/giu;

function listedSymbol(prefix,token,explicitIL=false){
 const il=prefix==='TASE:'||(!prefix&&explicitIL&&assetIdentity('TASE:'+token));
 const known=ticker=>il?!!assetIdentity('TASE:'+ticker):usSymbols.has(ticker);
 const ticker=!known(token)&&token.endsWith('.')?token.slice(0,-1):token;
 if(!known(ticker))return null;
 if(il)return 'TASE:'+ticker;
 if(prefix&&prefix!=='$')return prefix+ticker;
 return assetIdentity(ticker)?.symbol||ticker;
}
export function bareResearchSymbol(value){
 const found=value.matchAll(listed).next().value;
 if(!found||found[0]!==value||value!==value.toUpperCase())return null;
 return listedSymbol((found[1]||'').replace('TLV:','TASE:'),found[2]);
}

// Use the complete symbol, including share classes. Mask just this span for
// chart-intent parsing so e.g. "ATR" in a ticker slot is not an indicator.
export function eventStockMention(value){
 if(!historicalMarketEvent(value)&&!event.test(value)&&!publicFact.test(value))return null;
 const explicitIL=/בישראל|ישראלית|בתל[־ -]אביב|\b(?:Israel|Israeli|Tel Aviv)\b/iu.test(value);
 let match=null;
 for(const m of value.matchAll(listed)){
  const prefix=(m[1]||'').toUpperCase().replace('TLV:','TASE:');
  const raw=m[2],token=raw.toUpperCase(),before=value.slice(0,m.index);
  if(!prefix){
   if(/^(?:ATR|RSI|EMA|SMA|MA)$/.test(token)&&
      (/(?:ה[־-]|אינדיקטור\s+|indicator\s+|the\s+)$/iu.test(before)||
       (!/(?:מניית|מנית|סימול|טיקר|\b(?:ticker|stock))\s+$/iu.test(before)&&!/(?:מהשיא|משיא|from (?:its |the )?(?:peak|high))/iu.test(value))))continue;
   if(raw!==token&&(!/(?:מניית|מנית|סימול|טיקר|\b(?:ticker|stock))\s+$/iu.test(before)||raw.length<2))continue;
   if(/^(?:S|P)$/.test(token)&&/\bS\s*&\s*P\b/iu.test(value))continue;
   if(/^(?:I|A|IT|ON|ARE|OR|AN|FOR|BE|ALL|AT|IN|THE|IS|TO|AND|AS|OF|BY|CAN|DO|UP|NOW|LOW|HIGH|DROP|DOW|MA|EMA|SMA|ATR|RSI|AI|USD|CEO|IPO|ETF|EPS|SEC|FED|US|GDP|CPI|Q[1-4])$/.test(token)
      &&!/(?:מניית|מנית|סימול|טיקר|\b(?:ticker|stock|when did|when has))\s+$/iu.test(before)
      &&!/^\s+(?:ירד|נפל|קרס|צנח|על[הת]|זינק|הגיע|דיווח|חילק|נכנס|ביצע)/u.test(value.slice(m.index+m[0].length)))continue;
  }
  const symbol=listedSymbol(prefix,token,explicitIL);
  if(!symbol)continue;
  if(match)return null; // Multiple tickers belong to the normal disambiguator.
  match={symbol,masked:before+' '+value.slice(m.index+m[0].length)};
 }
 return match;
}
