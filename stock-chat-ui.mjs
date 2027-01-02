import {eventStockMention} from './chat-market-events.mjs';
import {chartIndicators} from './chart-indicators.mjs';
import {priceResearchLevels} from './price-research-levels.mjs';
import {researchPrice} from './research-price.mjs';
import {prepareAnalysisCandles} from './candle-quality.mjs';
import {subscriptionAccessError} from './subscription-access.mjs';
import {resumeWorkspaceChart} from './workspace-chart-resume.mjs';
import {createChatRequestTracker} from './chat-request-client.mjs';
import {chatRequestCopy} from './chat-request-copy.mjs';
import {questionAssetResolution,chatAssetClarification,chatAssetDataUnavailable,sameChatAsset,stockDiscoveryIntent} from './chat-asset-intent.mjs';
import {resolveDiscoveryContext} from './chat-discovery-context.mjs';
import {chatAnswerText} from './chat-answer-presentation.mjs';
import {chatPresentationCopy} from './chat-presentation-copy.mjs';
import {isLearningQuestion,mergeResearchActions} from './chat-request-intent.mjs';
import {issuerContext,publicMarketFreshIntent,publicMarketResearchEligible,publicMarketCorrectionIntent,publicResearchHistory} from './chat-public-research-intent.mjs';
import {currentUSMarketIntent} from './chat-market-intent.mjs';
import {chatThrottleDisplay} from './chat-throttle-copy.mjs';
import {localizedChatReply,renderChatReply} from './chat-reply-ui.mjs';
import {languageCode} from './interface-language.mjs';
import {entryStopText,compactEntryStopText,withoutScenarioText} from './entry-stop-scenario.mjs';
import {createVentureChartView} from './venture-chart-view.mjs';
import {showCreditPlans} from './exhausted-credits-ui.mjs';
import {createMarketFeedClient} from './market-feed-client.mjs';
import {journalIntent} from './journal-chat-core.mjs';
import {mountJournalDraft} from './journal-chat-ui.mjs';
import {marketSnapshotMetadata} from './market-quality.mjs';
import {dataFreshness,quoteSummary} from './data-freshness.mjs';
import {analysisReceipt} from './chart-analysis-context.mjs';
import {shouldSendOnEnter,isChatNearBottom,mountChatViewport} from './chat-interaction.mjs';
import {chartAttachment} from './chart-attachment.mjs';
import {mountChatHistory} from './conversation-history-ui.mjs';
import {mountConversationArchive} from './conversation-archive-ui.mjs';
import {recentAIBars,CHART_HISTORY_LIMIT} from "./chart-data.mjs";
import {authState,refreshAuth} from "./auth-ui.mjs";
import {stockContext,answerStockQuestion} from "./market-chat.mjs";
import {initLocalChart} from "./local-chart.mjs";
import {parseChartCommand,requestsChartControl} from './chat-chart-actions.mjs';
import {executeChartActions} from './chart-command-controller.mjs';
import {requestsChartAnalysis,hasAnalysisCandles} from './chart-analysis-request.mjs';
import {historyForModel,selectConversationMessages} from './conversation-context.mjs';
import {renderChatText,cleanCitationSources} from './chat-text.mjs';
import {chartLoadState} from './chart-load-state.mjs';

const $=id=>document.getElementById(id);
const log=$("chatLog"),message=$("chatInput"),badge=$("chatDataStatus");
const status=$("chatStatus"),form=$("chatForm"),chartSymbol=$("symbol");
const key="asaf_market_candles_v1";
const privateAccessKey="asaf_market_access_v1";
const chatRequests=createChatRequestTracker();
const marketStatus=$("marketFetchStatus");
const marketButton=$("marketFetch");
const localChart=createVentureChartView(initLocalChart());
let ventureActions=[];
function localCryptoReadout(data,lang,question=""){
 const today=new Date().toISOString().slice(0,10);
 const bars=data.interval==='1day'?data.bars.filter(b=>b.date<today):data.latestBarMayBePartial?data.bars.slice(0,-1):data.bars;
 if(bars.length<20||!bars.slice(-150).every(b=>[b.high,b.low,b.close].every(v=>Number.isFinite(v)&&v>0)&&b.low<=b.close&&b.close<=b.high))return null;
 const last=bars.at(-1),p=last.close,recent=bars.slice(-20),avg=n=>bars.slice(-n).reduce((s,b)=>s+b.close,0)/n;
 const fast=avg(20),slow=bars.length>=150?avg(150):null;
 const atr=chartIndicators(bars).atr14.at(-1);
 if(!Number.isFinite(atr)||atr<=0)return null;
 const lo=Math.min(...recent.map(b=>b.low)),hi=Math.max(...recent.map(b=>b.high));
 const n=researchPrice,he=lang==='he';
 const trend=slow===null?3:p>fast&&fast>slow?0:p<fast&&fast<slow?1:2;
 const prior=bars.slice(-21,-1),level=Math.max(...prior.map(b=>b.high));
 const volume=prior.reduce((sum,b)=>sum+b.volume,0)/20;
 const say=(a,b)=>he?a:b;
 const age=Date.now()-Date.parse(data.receivedAt);
 const sequence=bars.slice(-150).every((b,i,a)=>!i||Date.parse(b.date)-Date.parse(a[i-1].date)===86400000);
 const validVolume=bars.slice(-21).every(b=>Number.isFinite(b.volume)&&b.volume>0);
 const q=data.quote?.price;
 const ready=data.interval==='1day'&&slow&&sequence&&atr>0&&last.date===new Date(Date.parse(today)-86400000).toISOString().slice(0,10)&&age>=0&&age<900000&&Number.isFinite(q)&&q>0;
 const verdict=!ready
 ?say('להמתין — דרושים נתונים יומיים מלאים וציטוט עדכני.','Wait for complete daily data and a fresh quote.')
 :trend!==0?say('לא מתאים כרגע ללונג. נדרשת סגירה מעל MA20 כש־MA20 מעל MA150.','No long setup. Require close > MA20 > MA150.')
 :p<=level?say('להמתין. עדיין אין סגירה מעל שיא 20 הימים הקודמים, $'+n(level)+', במחזור גבוה מהממוצע.','Wait for a close above $'+n(level)+' on above-average volume.')
 :q<=level?say('לא מתאים כרגע. המחיר חזר לרמת הפריצה $'+n(level)+' או מתחתיה.','No entry. Price slipped back to or below $'+n(level)+'.')
 :!validVolume||last.volume<=volume?say('להמתין. אין אישור לפריצה במחזור מעל ממוצע 20 הימים הקודמים.','Wait. No above-average volume confirmation.')
 :q-level>atr?say('להמתין. המחיר כבר יותר מ־ATR אחד מעל רמת הפריצה $'+n(level)+'.','Wait. Price is more than one ATR above $'+n(level)+'.')
 :say('כן, התנאים הטכניים ללונג מתקיימים. הסגירה פרצה את $'+n(level)+' במחזור מעל הממוצע והמגמה חיובית. חזרה מתחת לרמה מבטלת את האיתות.','Potential long. Bullish breakout above $'+n(level)+' on strong volume. A move below that level invalidates it.');
 const zone=ready&&trend===0&&p>level&&q>level&&validVolume&&last.volume>volume&&q-level<=atr;
 const plan=!ready?'':zone?say('אזור כניסה לפי הכלל מעל $'+n(level)+' ועד $'+n(level+atr)+' · ציטוט אחרון $'+n(q),'Entry zone above $'+n(level)+' up to $'+n(level+atr)):
 say('אין כניסה מאושרת כעת. הרמה הבאה למעקב היא $'+n(hi)+'. נדרשת סגירה יומית מעליה במגמה חיובית ובמחזור מעל ממוצע 20 הימים.','No confirmed entry. Watch for a bullish daily close above $'+n(hi)+' on above-average volume.');
 const wantExit=/נכנסתי|קניתי|my entry|bought|entered|יציא|לצאת|סטופ|הפסד|למכור|מימוש|יעד|סיכו|exit|stop|sell|target|profit|risk/iu.test(question);
 const wantEntry=/כניס|להי?כנס|כדאי|שווה|לקנות|entry|enter|buy/iu.test(question);
 const wantMA=/ממוצע|\b(?:ema|sma|ma)\d*|moving average/iu.test(question);
 const wantLevels=/תמיכ|התנגדו|support|resistance/iu.test(question);
 const wantVol=/מחזור|נפח|volume/iu.test(question);
 const wantATR=/תנודתיות|atr/iu.test(question);
 const wantMacd=/MACD|מקדי/iu.test(question);
 const wantRSI=/rsi|מומנטום/iu.test(question);
 const short=/שורט|\bshort\b/iu.test(question);
 const full=/הכל|הכול|מלא|מפורט|full|everything/iu.test(question)||!(wantEntry||wantExit||wantMA||wantLevels||wantVol||wantATR||wantRSI||wantMacd);
 const out=[];
 const historyOK=data.interval==='1day'&&sequence&&last.date===new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
 if(!historyOK)out.push(say('היסטוריה יומית חסרה או ישנה. הערכים מתייחסים לנר האחרון הזמין בלבד.','Incomplete or stale history. Historical values only.'));
 if(short)out.push(say('הכלל שנבדק מיועד ללונג בלבד. אין איתות שורט מחושב.','Only a long setup is evaluated. No short signal.'));
 if((full||wantEntry)&&!short)out.push(verdict,plan);
 const supplied=question.replace(/במחיר של/g,"במחיר").match(/(?:נכנסתי|קניתי|מחיר כניסה שלי|my entry|bought|entered)\s*(?:במחיר|ב|at|is)?[\s:־$-]*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)/iu);
 const paid=supplied?Number(supplied[1].replaceAll(',','')):null;
 if((full||wantExit||wantEntry)&&!short){
  const base=supplied?paid:zone?q:hi;
  if(ready&&Number.isFinite(base)&&base>2*atr){
   const stop=base-2*atr;
   out.push(supplied?say('לפי מחיר הכניסה שמסרת','Using your supplied entry'):zone?say('דוגמה לפי הציטוט האחרון','Example using the latest quote'):say('תרחיש מותנה בלבד לפי רמת הפריצה הבאה','Conditional example at the next breakout level'));
   out.push(say('בסיס $','Basis $')+n(base)+' · '+say('סטופ לדוגמה $','Example stop $')+n(stop)+' (2×ATR)');
   out.push(say('יעד 1 (1R) $','Target 1 (1R) $')+n(base+2*atr)+' · '+say('יעד 2 (2R) $','Target 2 (2R) $')+n(base+4*atr));
   if(supplied&&q<=stop)out.push(say('הציטוט כבר בגובה הסטופ המחושב או מתחתיו.','The quote is at or below the calculated stop.'));
   if(!supplied&&wantExit)out.push(say('לעסקה פתוחה אפשר לכתוב ״נכנסתי ב…״ עם המחיר לחישוב מחדש.','For an open position, provide your entry price.'));
  }else if(wantExit)out.push(say('חסר מחיר תקין או רצף נרות עדכני לחישוב סטופ ויעדים.','A valid price and current bars are required for exits.'));
 }
 if(full||wantMA||short){
  const lengths=new Set([20,50,100,150,200]);
  for(const m of question.matchAll(/(?:ממוצע(?:ים)?|sma|ema|ma)\s*[-־]?\s*(\d{1,4})/giu))lengths.add(Number(m[1]));
  const exponential=/ema|מעריכי/iu.test(question);
  const values=[];
  for(const len of lengths){
   if(len<1||len>bars.length){values.push('MA'+len+' — '+say('חסרים נרות','insufficient bars'));continue;}
   let value=avg(len);
   if(exponential){
    value=bars.slice(0,len).reduce((sum,b)=>sum+b.close,0)/len;
    for(const b of bars.slice(len))value+=(b.close-value)*2/(len+1);
   }
   values.push((exponential?'EMA':'MA')+len+' $'+n(value)+' '+(p>value?'↑':p<value?'↓':'='));
  }
  out.push(values.join(' · '),say('↑ הסגירה מעל הממוצע, ↓ מתחתיו','↑ close above average, ↓ below'));
 }
 if(full||wantLevels||short)out.push(say('שפל ושיא ב־20 נרות כנקודות ייחוס','20-bar range')+' $'+n(lo)+' – $'+n(hi));
 if(full||wantLevels){
  const levels=priceResearchLevels(bars,{latestBarMayBePartial:false});
  const show=values=>values?.length?values.map(x=>'$'+n(x)).join(' / '):say('לא זוהתה','None identified');
  out.push(last.date+' · '+say('תמיכה אפשרית ','Candidate support ')+show(levels?.support)+' · '+say('התנגדות אפשרית ','Candidate resistance ')+show(levels?.resistance));
 }
 if(full||wantVol||wantEntry)out.push(validVolume?say('מחזור ביחס לממוצע 20 הימים הקודמים ×','Volume vs prior 20-day average ×')+n(last.volume/volume):say('חסר מחזור להשוואה.','Volume comparison unavailable.'));
 if(full||wantATR||wantExit||wantEntry)out.push('ATR(14) SMA $'+n(atr)+' ('+n(100*atr/p)+'%)');
 if(wantMacd){
  if(bars.length<34)out.push(say('אין מספיק נרות לחישוב MACD.','Insufficient bars for MACD.'));
  else{
   const ema=(arr,k)=>{
    let v=arr.slice(0,k).reduce((a,b)=>a+b,0)/k;
    return [v,...arr.slice(k).map(x=>v+=(x-v)*2/(k+1))];
   };
   const closes=bars.map(b=>b.close),a=ema(closes,12).slice(14),diff=ema(closes,26).map((v,i)=>a[i]-v),signal=ema(diff,9).at(-1);
   out.push('MACD(12,26,9) '+n(diff.at(-1))+' · Signal '+n(signal)+' · Histogram '+n(diff.at(-1)-signal));
  }
 }
 if(full||wantRSI){
  let up=0,down=0;
  for(let i=1;i<bars.length;i++){
   const delta=bars[i].close-bars[i-1].close;
   up=(i<=14?up:up*13/14)+Math.max(0,delta);
   down=(i<=14?down:down*13/14)+Math.max(0,-delta);
  }
  out.push('RSI(14) '+n(up+down?100*up/(up+down):50));
 }
 out.push(data.symbol.replace('COINLORE:','')+' · '+last.date+' UTC · '+say('סגירה $','Close $')+n(p));
 if(full||/מגמ|trend/iu.test(question))out.push((he?['מגמה חיובית','מגמה שלילית','מגמה מעורבת','אין מספיק היסטוריה']:['Bullish','Bearish','Mixed','Limited history'])[trend]);
 out.push(say('חישוב מקומי · CoinLore · גרף יומי','Local calculation · CoinLore · daily'));
 return out.filter(Boolean).join('\n');
}
let verifiedCrypto=null;
let loaded=null,lastVisibleChart=null,chartRevision=0;
const normSymbol=()=>String(chartSymbol.value||"").trim().toUpperCase().replace(/[^A-Z0-9:._-]/g,"").slice(0,30).replace(/^TLV:/,'TASE:');
// Deterministic calculated levels follow UI switches; model prose keeps its original language.
const scenarioBubbles=new Map(),analysisReceipts=new Map();
function renderScenario(section,plan){section.replaceChildren();const main=document.createElement('div');section.append(main);renderChatText(main,compactEntryStopText(plan,document.documentElement.lang));if(plan?.available){const details=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('div');summary.textContent=(chatPresentationCopy[languageCode(document.documentElement.lang)]||chatPresentationCopy.en).details;details.append(summary,body);section.append(details);renderChatText(body,entryStopText(plan,document.documentElement.lang))}}
function appendScenario(bubble,plan){const section=document.createElement('div');section.className='chat-entry-stop';bubble.append(section);scenarioBubbles.set(section,plan);renderScenario(section,plan)}
window.addEventListener('asaf:language',()=>{for(const [node,source] of analysisReceipts){if(!node.isConnected){analysisReceipts.delete(node);continue}node.textContent=window.asafTranslate?.(source)||source}for(const [section,plan] of scenarioBubbles){if(!section.isConnected){scenarioBubbles.delete(section);continue}renderScenario(section,plan)}});
log.chatViewport=mountChatViewport(log,message);
function say(role,content){
 const item=document.createElement("div");
 item.className="bubble "+role;
 item.setAttribute('role','group');
 item.setAttribute('aria-label',role==='user'?'אתה':'ASAF AI');
 if(role==='user'){item.translate=false;item.dir='auto'}
 item.textContent=content;
 if(role==="user")log.chatViewport?.hide();
 log.append(item);
 log.scrollTop=log.scrollHeight;
 return item;
}
const cryptoIntervals=new Set(['1day']);
function cryptoResearchSymbol(value){
 const symbol=String(value||'').toUpperCase();
 if(symbol.startsWith('COINLORE:'))return symbol;
 // Bare BTC/ETH and their USD pairs are the supported CoinLore research
 // assets; exchange-qualified tickers such as NYSEARCA:BTC remain stocks.
 const pair=/^(BTC|ETH)(?:[-/]?USD)?$/.exec(symbol);if(pair)return 'COINLORE:'+pair[1]+'USD';
 return null;
}
function datasetContext(symbol,bars,meta){
 return {...stockContext(symbol,bars,meta),...marketSnapshotMetadata(meta),source:meta.source,...(meta.source==='CoinLore'?{internalResearchOnly:true,coverage:meta.coverage||'CoinLore aggregated crypto data',quote:meta.quote,latestBarMayBePartial:meta.latestBarMayBePartial===true}:{} )};
}
function currentContext(){
 if(!loaded) return null;
 const now=normSymbol();
 if(now!==loaded.symbol) {
   badge.textContent="⚠️ נתוני "+loaded.symbol+" אינם תואמים לגרף "+now+". בקש בצ׳אט לפתוח את המניה הרצויה.";
   return null;
 }
 return loaded.context;
}
function renderStatus(){
 const attribution=$("marketAttribution");
 if($('marketCoverage'))$('marketCoverage').textContent=loaded?.source==='CoinLore'?'CoinLore בלבד · קריפטו · ניסוי מחקר פנימי · רענון REST ידני, לא זרם עסקאות':loaded?.coverage||'כיסוי הנתונים לא אומת; יש לרענן את הגרף';
 if(attribution)attribution.hidden=!(loaded&&loaded.source==="Twelve Data"&&normSymbol()===loaded.symbol);
 if(!loaded){badge.textContent="אין נתוני גרף מחוברים. כשהפיד יחובר, הנרות יוצגו בגרף וישמשו לניתוח אוטומטי בעת שליחת שאלה.";return;}
 const now=normSymbol();
 badge.textContent=now===loaded.symbol?
 "✓ "+(loaded.source==="CoinLore"?"CoinLore בלבד · ניסוי מחקר פנימי · רענון REST לכל היותר פעם בדקה, לא פיד עסקאות":loaded.source==="Twelve Data"?"ספק Twelve Data (ייתכן עיכוב)":loaded.source==="Intrinio"?"Intrinio · נרות יומיים · ניסיון פנימי":"מקור לא מאומת")+" | "+loaded.symbol+" | "+loaded.interval+" | נר אחרון: "+loaded.context.date+" | "+loaded.context.bars+" נרות"+(loaded.source==="CoinLore"?" | סגירת הנר: $"+loaded.context.close+" | "+quoteSummary(loaded)+" | "+dataFreshness(loaded)+" | נרות יומיים שהושלמו בלבד":" | "+dataFreshness(loaded)):
 "⚠️ הנתונים שייכים לסימול "+loaded.symbol+" שהוזן, אבל הגרף הנבחר הוא "+now+". הנתונים לא ישמשו לניתוח הסימול האחר.";
}
// Update receipt age even when automatic provider refresh is disabled.
setInterval(()=>{if(!document.hidden)renderStatus()},15000);
function restore(){
 try{
  const saved=JSON.parse(sessionStorage.getItem(key)||"null");
  if(saved?.source==='Twelve Data'){sessionStorage.removeItem(key);return;}
  if(saved&&(saved.source==="Twelve Data"||saved.source==='CoinLore'&&saved.internalResearchOnly===true&&cryptoResearchSymbol(saved.symbol)===saved.symbol&&cryptoIntervals.has(saved.interval))&&Array.isArray(saved.bars)&&typeof saved.symbol==="string"&&/^[A-Z0-9:._-]{1,30}$/.test(saved.symbol)){
    saved.bars=saved.bars.slice(-CHART_HISTORY_LIMIT); // The page default or explicit link owns selection; cached candles never override it.
    chartRevision++;const meta={source:saved.source,interval:saved.interval||"1day",receivedAt:saved.receivedAt||null,...marketSnapshotMetadata(saved),...(saved.source==='CoinLore'?{internalResearchOnly:true,coverage:saved.coverage||'CoinLore aggregated crypto data',quote:saved.quote,latestBarMayBePartial:saved.latestBarMayBePartial===true}:{})};const checked=prepareAnalysisCandles(saved.bars,{...meta,minBars:21});saved.bars=checked.bars;if(checked.quality)Object.assign(meta,{dataQuality:checked.quality,barPolicy:'previous-daily-sessions',latestBarMayBePartial:false});loaded={symbol:saved.symbol,bars:saved.bars,...meta,context:datasetContext(saved.symbol,saved.bars,meta)};
    if(normSymbol()===saved.symbol){
      const selector=$('marketInterval');
      if(Array.from(selector.options||[]).some(option=>option.value===loaded.interval))selector.value=loaded.interval;
      localChart.setData(saved.symbol,saved.bars);
    }
  }
 }catch{}
 renderStatus();
}
// The free AI endpoint is a real LLM. The old keyword-based responder is now
// available only after an explicit click on "local mathematical analysis".
const freeAiAccessKey="asaf_free_ai_code_v1";
const aiStatus=$("freeAiStatus"),imageStatus=$("chatImageStatus");
const imageInput=null; // Graph uploads are no longer part of the product.
let pendingImage=null,chatBusy=false,requestController=null,requestInvalidated=null,conversationEpoch=0;
let conversation=[];
mountConversationArchive({readCurrent:()=>({symbol:normSymbol(),messages:conversation.slice(-8)}),isBusy:()=>chatBusy});
function rememberSymbol(){const symbol=normSymbol();if(symbol){const url=new URL(location.href);url.searchParams.set("symbol",symbol);history.replaceState(null,"",url)}}
function datasetReady(){rememberSymbol();if(loaded?.presentation==='server-raster'){window.dispatchEvent(new Event('asaf:dataset-cleared'));window.dispatchEvent(new CustomEvent('asaf:provider-image-ready',{detail:{symbol:loaded.symbol,interval:loaded.interval,receivedAt:loaded.receivedAt,latestBarTime:loaded.context.date}}));return;}if(loaded)window.dispatchEvent(new CustomEvent('asaf:dataset-ready',{detail:{symbol:loaded.symbol,bars:loaded.bars,source:loaded.source,interval:loaded.interval,receivedAt:loaded.receivedAt,...marketSnapshotMetadata(loaded),...(loaded.source==='CoinLore'?{internalResearchOnly:true,coverage:loaded.coverage,quote:loaded.quote,latestBarMayBePartial:loaded.latestBarMayBePartial}:{})}}))}
// Changing the chart invalidates pending analysis, not the conversation itself.
// Previous messages retain their own chartContext and are historical references.
const chatHistory=mountChatHistory({host:log,isBusy:()=>chatBusy,onNew:()=>{resetRequest({clearHistory:true});log.replaceChildren()},onOpen:messages=>{resetRequest({clearHistory:true});conversation=messages.slice();log.replaceChildren();for(const m of conversation){const bubble=say(m.role==='user'?'user':'bot','');if(m.uiReceipt){renderChatReply(bubble,{before:m.content,answer:''});continue}renderChatReply(bubble,{before:m.toolReceipt||'',answer:withoutScenarioText(m.content,m.tradeScenario,m.responseLanguage||'he'),citationSources:m.citationSources});if(m.tradeScenario)appendScenario(bubble,m.tradeScenario)}}});
function resetRequest({clearHistory=false}={}){
 const invalidate=requestInvalidated;requestInvalidated=null;
 lastVisibleChart=null;conversationEpoch++;requestController?.abort();requestController=null;chatBusy=false;
 if(clearHistory)conversation=[];
 invalidate?.({clearHistory});
 pendingImage=null;form.querySelector('button').disabled=false;if($('cancelChat'))$('cancelChat').disabled=true;if(imageInput)imageInput.value='';if($('chatRequestState'))$('chatRequestState').textContent='';if($('chartCapturePanel'))$('chartCapturePanel').hidden=true;
}
$('cancelChat')?.addEventListener('click',()=>requestController?.abort());
window.addEventListener('asaf:logout',()=>{verifiedCrypto=null;resetRequest({clearHistory:true});log.replaceChildren();sessionStorage.removeItem(freeAiAccessKey);});
function setAiStatus(text){if(aiStatus)aiStatus.textContent=text}
async function shrinkImage(source){
 const isFile=typeof File!=="undefined"&&source instanceof File;
 if(isFile&&source.size>4500000)throw Error("תמונה גדולה מדי (מקסימום 4.5MB)");
 const url=isFile?URL.createObjectURL(source):source;
 try{
  const img=await new Promise((resolve,reject)=>{
   const element=new Image();
   element.onload=()=>resolve(element);
   element.onerror=()=>reject(Error("לא הצלחתי לפתוח את התמונה"));
   element.src=url;
  });
  const scale=Math.min(1,1050/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext("2d");ctx.fillStyle="white";
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  let data=canvas.toDataURL("image/jpeg",0.72);
  if(data.length>205000)data=canvas.toDataURL("image/jpeg",0.48);
  if(data.length>205000)throw Error("התמונה גדולה מדי לעיבוד. נסה לחתוך את הגרף.");
  return data;
 }finally{if(isFile)URL.revokeObjectURL(url)}
}
function installVentureSnapshot(result,symbol){
 if(result.presentation!=='server-raster'||result.source!=='Twelve Data'||result.symbol!==(symbol.startsWith('TASE:')?symbol:symbol.split(':').at(-1))||result.interval!==$('marketInterval').value||!Number.isInteger(result.candleCount)||result.candleCount<21)throw Error('תמונת הגרף אינה תואמת לבחירה.');
 if(symbol.startsWith('TASE:')&&(result.market!=='IL'||result.currency!=='ILS'||result.priceUnit!=='major'))throw Error('מטבע ויחידות המחיר של גרף תל אביב לא אומתו.');
 chartRevision++;lastVisibleChart=null;
 const meta={source:'Twelve Data',interval:result.interval,receivedAt:result.receivedAt,...marketSnapshotMetadata(result)};
 loaded={symbol,presentation:'server-raster',...meta,context:{symbol,date:result.latestBarTime,bars:result.candleCount,...meta},image:result.image,imageLanguage:result.imageLanguage,firstVisibleBarTime:result.firstVisibleBarTime,chartSettings:result.chartSettings,...(result.scannerContext?{scannerContext:result.scannerContext}:{}),analysisRequestId:result.analysisRequestId,researchLegend:result.researchLegend,readingSummary:result.readingSummary,accessibleLevels:result.accessibleLevels,indicatorLegend:result.indicatorLegend,annotationCount:result.annotationCount};
 localChart.setSnapshot({...result,symbol});sessionStorage.removeItem(key);renderStatus();datasetReady();
}
async function runVentureActions(actions,{signal,epoch,forceRender=false}={}){
 const selection=actions.filter(a=>a.type==='symbol'),symbols=[...new Set(selection.map(a=>a.symbol))];
 if(symbols.length>1)return {changed:false,messages:['אפשר לפתוח מניה אחת בכל בקשה.']};
 const selected=symbols[0];
 if(selected&&selected!==normSymbol()){chartRevision++;loaded=null;ventureActions=[];$('marketInterval').value='1day';chartSymbol.value=selected;$('activeSymbol').textContent=selected;localChart.clear();rememberSymbol();renderStatus();}
 const current=()=>epoch===conversationEpoch&&!signal?.aborted;
 if(!loaded||loaded.symbol!==normSymbol()||loaded.interval!==$('marketInterval').value){
  try{await loadMarketData({fromChat:true,signal,isCurrent:current});}catch(e){if(e.subscriptionRequired||e.code==='chart_interval_unsupported')throw e;return {changed:false,dataLoadAttempted:true,messages:['לא נטענו נתונים: '+e.message]};}
 }
 if(!current())throw new DOMException('Cancelled','AbortError');
 const render=actions.filter(a=>a.type!=='symbol');
 if(!render.length&&!forceRender){window.dispatchEvent(new Event('asaf:chart-actions'));return {changed:true,dataLoadAttempted:true,messages:['נפתחה תמונת מחקר מהשרת עבור '+normSymbol()+'.']};}
 const next=mergeResearchActions(ventureActions,render),symbol=normSymbol(),interval=$('marketInterval').value,language=globalThis.document?.documentElement?.lang||'he';
 const response=await fetch('/.netlify/functions/public-market',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({symbol,interval,language,actions:next,cachedOnly:true,...(loaded?.scannerContext?{analysisRequestId:loaded.analysisRequestId,scannerContext:{...loaded.scannerContext,autoAnnotate:false}}:{})}),signal});
 const result=await response.json();if(!response.ok)throw subscriptionAccessError(response,result)||Error(result.error||'לא ניתן לעדכן את תמונת המחקר.');
 if(!current()||normSymbol()!==symbol||$('marketInterval').value!==interval||(globalThis.document?.documentElement?.lang||'he')!==language)throw new DOMException('Cancelled','AbortError');
 installVentureSnapshot(result,symbol);ventureActions=next;window.dispatchEvent(new Event('asaf:chart-actions'));
 return {changed:true,dataLoadAttempted:true,messages:['תמונת המחקר עודכנה בשרת.',...(result.messages||[])]};
}
async function runChatActions(actions,{signal,epoch}={}){
 if(!cryptoResearchSymbol(actions.find(a=>a.type==='symbol')?.symbol||normSymbol())&&loaded?.source!=='Intrinio')return runVentureActions(actions,{signal,epoch});
 const result=await executeChartActions(actions,{
  signal,isCurrent:()=>epoch===conversationEpoch,
  getSymbol:normSymbol,
  getData:()=>loaded?.symbol===normSymbol()?loaded:null,
  selectSymbol(symbol){chartRevision++;lastVisibleChart=null;loaded=null;$('marketInterval').value='1day';chartSymbol.value=symbol;$('activeSymbol').textContent=symbol;localChart.clear();rememberSymbol();try{sessionStorage.removeItem(key)}catch{}renderStatus();window.dispatchEvent(new Event('asaf:dataset-cleared'));},
  fetchData:()=>loadMarketData({fromChat:true,signal,isCurrent:()=>epoch===conversationEpoch}),
  applyRender:actions=>localChart.applyActions(actions)
 });
 if(result.changed){chartRevision++;renderStatus();if(loaded?.symbol===normSymbol())datasetReady();window.dispatchEvent(new Event('asaf:chart-actions'));}
 return result;
}
async function ask(q,extra={}){
 if(chatBusy)return;
 let question=String(q||"").trim();
 if(!question)return;
 const pendingIssuer=ask.pendingIssuer;
 ask.pendingIssuer=null;
 let contextualIssuer=false;
 if(!extra.retryPayload&&!extra.newsArticleId&&!extra.image&&!extra.checkRequest&&!extra.resendRequest){
  const replySymbol=pendingIssuer?.epoch===conversationEpoch&&/^[A-Z0-9:.-]{1,25}$/iu.test(question)?question:null;
  const active=normSymbol();
  const chosen=active&&(loaded?.symbol===active||window.location?.href&&new URL(window.location.href).searchParams.get('symbol')===active);
  const original=replySymbol?pendingIssuer.question:question;
  const bound=issuerContext(original,{symbol:replySymbol||(chosen?active:null),history:conversation});
  if(bound?.missing){
   ask.pendingIssuer={epoch:conversationEpoch,question:original};
   say('user',question);
   say('bot',languageCode(document.documentElement?.lang)==='he'?'על איזו מניה מדובר? כתוב רק את הסימול, למשל NVDA, ואבדוק את השאלה שלך.':'Which stock do you mean? Reply with just the ticker, for example NVDA.');
   return;
  }
  if(bound){question=bound.message;contextualIssuer=true;}
 }
 const pending=ask.comparisonClarification;
 ask.comparisonClarification=null;
 if(pending&&pending.epoch===conversationEpoch&&!extra.retryPayload&&!extra.newsArticleId&&!extra.image&&!extra.checkRequest){
  const short=question.replace(/^(?:התכוונתי ל|התכוונתי |אני מתכוון ל|I meant )/iu,'').replace(/(?: בבקשה| please)?[.!]?$/iu,'').trim();
  const index=[/^(?:ה?ראשו(?:ן|נה)|first|1)$/iu,/^(?:ה?שני(?:י?ה)?|second|2)$/iu,/^(?:ה?שלישי(?:ת)?|third|3)$/iu].findIndex(re=>re.test(short));
  const selected=pending.candidates.find((c,i)=>i===index||c.symbol===short.toUpperCase()||c.symbol.split(':').at(-1)===short.toUpperCase().replace(/^\$/,'')||c.name.split(/\s+/).some(n=>n.toLowerCase()===short.toLowerCase()));
  if(selected){
   const ticker=selected.symbol.split(':').at(-1);
   question=/שלה|שלו/u.test(pending.question)?pending.question.replace(/שלה|שלו/u,'של '+ticker):ticker+' · '+pending.question;
  }
 }
 chatBusy=true;
 const epoch=conversationEpoch;
 let requestLanguage=languageCode(document.documentElement?.lang);
 const submitButton=form.querySelector('button');
 submitButton.disabled=true;if($("cancelChat"))$("cancelChat").disabled=false;
 const requestState=$('chatRequestState');
 if(requestState)requestState.textContent='מכין את החיבור ונתוני הגרף…';
 const activeController=new AbortController();requestController=activeController;
 let preparedPayload=extra.retryPayload||null,localReceipt=extra.retryPayload?.chartToolReceipt||'',commandLoadAttempted=false,chartActionsCompleted=false;
 let timedOut=false;
 let requestTimeout=setTimeout(()=>{timedOut=true;activeController.abort()},30000);
 let slowNotice=null;
 say("user",question);
 const waiting=say("bot","כותב תשובה…");
 requestInvalidated=({clearHistory})=>{
  clearTimeout(requestTimeout);clearTimeout(slowNotice);
  if(clearHistory)return;
  renderChatReply(waiting,{before:localReceipt,answer:preparedPayload?.requestId?chatRequestCopy('recovery',requestLanguage):'הבקשה נעצרה כי בחירת הגרף או הנתונים השתנתה. אפשר לשלוח שוב על הגרף החדש.'});
  if(!message.value.trim()){message.value=question;message.dispatchEvent(new Event('input'))}
 };
 try{
  if(window.asafWaitForInterfaceLanguage)await window.asafWaitForInterfaceLanguage();
  if(epoch!==conversationEpoch)return;
  if(activeController.signal.aborted)throw new DOMException('Cancelled','AbortError');
  requestLanguage=languageCode(document.documentElement?.lang);
  await refreshAuth();
  if(epoch!==conversationEpoch)return;
  if(activeController.signal.aborted)throw new DOMException('Cancelled','AbortError');
  if(authState.checkAvailable===false)throw Error("לא ניתן לבדוק את החיבור לחשבון כרגע. השאלה נשמרה; נסה שוב כשהחיבור חוזר.");
  const recovery=extra.resendRequest?null:extra.checkRequest||chatRequests.find(authState.memberId,question);
  let code='',image=null,discovery=null,broadMarket=false,freshResearch=!extra.newsArticleId&&publicMarketFreshIntent(question),textResearch=false;
  if(recovery){
   preparedPayload=preparedPayload||{requestId:recovery.id,message:question,language:recovery.language,chartRevision:-1,requestStatusOnly:true};
   if(requestState)requestState.textContent=chatRequestCopy('check',requestLanguage);
  }else{
  const giftOnly=authState.giftChatOnly===true;
  const intentQuestion=window.asafCanonicalPrompt?.(question)||question;
  const group=authState.enabled&&!giftOnly&&!extra.image&&!extra.newsArticleId&&questionAssetResolution(question,{history:conversation,compare:true});
  if(group?.exercise&&!extra.retryPayload){
   if(!authState.authenticated)throw Error('יש להיכנס לחשבון כדי לקבל תשובה.');
   preparedPayload={requestId:extra.requestId,message:question,language:requestLanguage,source:'none',symbol:'',chartRevision,exercise:true,history:selectConversationMessages(historyForModel(conversation),question)};
   textResearch=true;
   freshResearch=false;
   clearTimeout(requestTimeout);
   requestTimeout=setTimeout(()=>{timedOut=true;activeController.abort()},65000);
  }else if(group?.status==='comparison'&&!extra.retryPayload?.requestId){
   ask.pendingAssetChoice=null;
   if(!authState.authenticated)throw Error('יש להיכנס לחשבון כדי להשוות מניות.');
   const english=requestLanguage!=='he';
   const description=group.symbols.map(s=>s.split(':').at(-1)).join(' / ');
   waiting.textContent=(english?'Checking daily data for ':'בודק נתונים יומיים עבור ')+description;
   const refs=await Promise.all(group.symbols.map(async symbol=>{
    const response=await fetch('/.netlify/functions/public-market',{method:'POST',credentials:'same-origin',signal:activeController.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({symbol,interval:'1day',language:requestLanguage})});
    const snapshot=await response.json();
    if(!response.ok)throw subscriptionAccessError(response,snapshot)||Error(symbol+' · '+(snapshot.error||'Chart unavailable'));
    if(snapshot.presentation!=='server-raster'||snapshot.symbol!==symbol.split(':').at(-1)||snapshot.source!=='Twelve Data'||snapshot.interval!=='1day'||!Number.isInteger(snapshot.candleCount)||snapshot.candleCount<21||!snapshot.receivedAt)throw Error(symbol+' · '+(english?'Missing verified daily chart':'חסר גרף יומי מאומת'));
    return {symbol,receivedAt:snapshot.receivedAt};
   }));
   if(epoch!==conversationEpoch||activeController.signal.aborted)return;
   localReceipt=(english?'Comparison · ':'השוואה · ')+description;
   preparedPayload={requestId:extra.requestId,message:question,language:requestLanguage,source:'Twelve Data',interval:'1day',useServerMarket:true,...refs[0],compareRefs:refs,chartRevision,history:selectConversationMessages(historyForModel(conversation),question)};
   freshResearch=false;
   clearTimeout(requestTimeout);
   requestTimeout=setTimeout(()=>{timedOut=true;activeController.abort()},65000);
  }else{
  if(group?.status==='ambiguous'&&!extra.retryPayload&&/שלה|שלו|אותה|אותו|\bits?\b/iu.test(question)){
   ask.comparisonClarification={epoch,candidates:group.candidates,question};
   waiting.textContent=chatAssetClarification(group,requestLanguage);return;
  }
  const topicText=intentQuestion.trim();
  // A ticker like ATR or OPEN in a historical question is not a chart command.
  const tradeText=freshResearch?(eventStockMention(topicText)?.masked??topicText):topicText;
  const tradeTopic=/(?:תחתית כפולה|פסגה כפולה|כוס וידית|ראש וכתפיים|קו הצוואר|תבנית נרות|תעלת (?:ה?מחיר|מסחר)|שיאים יורדים|שפלים עולים|ריטסט|בולינגר|פיבונאצ|נר(?:ות)? (?:היפוך|פטיש|בולע|דוג[׳\x27]?י)|פער (?:ה?מחיר|פתיחה)|גאפ|\b(?:ADX|DI|OBV|VWAP|BBANDS|BOLLINGER|STOCH|FIBONACCI|ICHIMOKU|SUPERTREND)\b|מומנטום|מקדי|MACD|נכנסתי|קניתי|my entry|bought|entered|כניס[הת]|להי?כנס|להיכנס|יציא[הת]|לצאת|למכור|לקנות|קני[יה]|סטופ|עצירת הפסד|מימוש|יעד|מטרת מחיר|ממוצע|סיכו[ין]|שווה|כדאי|תמיכ|התנגדו|מחזור|נפח מסחר|מגמה|תנודתיות|תוחלת|יחס סיכוי|פריצה|לונג|שורט|\b(?:(?:sma|ema|ma|rsi|atr)\s*\d*|stop(?:loss)?|risk|reward|exit|entry|buy|sell|enter|targets?|take profit|moving averages?|support|resistance|volume|trend|breakout)\b)/iu.test(tradeText)
   &&!/(?:מה זה(?! אומר)|מהו המושג|איך מחשבים|איך לחשב|איך משתמשים|אל תנתח|לא לנתח|מה המשמעות של|הגדרה של|what is an? |how to calculate|define |חדשות|דוחות|קרדיט|מנוי|סיסמה|כניסה לאתר|כניסה לחשבון)/iu.test(tradeText)
   &&!/(?:מכפיל רווח|מחיר ממוצע למודעה|ממוצע למשתמש|הוצאות הון|שיעור מס|הכנסות מפרסום)/iu.test(tradeText)
   &&!extra.newsArticleId&&!extra.image&&!giftOnly&&!isLearningQuestion(topicText)
   &&!/(?:הוסף|תוסיף|סמן|צייר|תצייר|הסר|draw|add |remove )/iu.test(tradeText);
  const cleaned=tradeTopic?topicText.replace(/\b(?:btc|eth|aapl|msft|nvda|tsla|mu|spy)\b/giu,t=>t.toUpperCase()).replace(/\b(?:sma|ema|ma|rsi|atr)\s*\d*\b/giu,' ').replace(/\b(?:entry|exit|adx|di|obv|vwap|bbands|bollinger|stoch|fibonacci|ichimoku|supertrend|macd|stop|loss|volume|targets?|buy|sell|risk|reward|take|profit)\b/giu,' '):topicText;
  const resolved=tradeTopic?questionAssetResolution(cleaned,{history:conversation}):null;
  const entryFollow=tradeTopic&&(!resolved.symbol||resolved.symbol===loaded?.symbol)&&resolved.status!=='ambiguous'&&
   !/\b[A-Za-z]{1,6}:[A-Za-z0-9.]+|\b[A-Z]{2,6}\b/.test(cleaned)&&
   (resolved.status!=='unknown'||/^(?:מה|ומה|תן|תראה|איפה|מתי|האם|כמה|איך|אז|נקוד|ממוצע|יציאה|כניסה|סטופ|יעד)/u.test(topicText)&&!/(?:מניית|מניה של|על מניה|של חברת|על חברת)/u.test(topicText))&&
   loaded?.source==='CoinLore'&&loaded.symbol===normSymbol();
  if(entryFollow&&extra.retryPayload&&(extra.retryPayload.symbol!==loaded.symbol||extra.retryPayload.interval!==loaded.interval)){
   waiting.textContent='הגרף השתנה מאז הבקשה. ציין את הסימול המבוקש כדי לבדוק כניסה.';return;
  }
  const selectedAsset=entryFollow?{symbol:loaded.symbol,followup:true,status:'resolved'}:tradeTopic?resolved:questionAssetResolution(intentQuestion,{history:conversation});
  const cryptoEntry=tradeTopic&&(entryFollow||/^COINLORE:/.test(selectedAsset.symbol||''))&&(!extra.retryPayload||entryFollow)&&!extra.newsArticleId&&!extra.image&&!giftOnly;
  if(selectedAsset.researchOnly&&!extra.newsArticleId&&!extra.retryPayload&&(extra.image||!publicMarketResearchEligible(intentQuestion))){waiting.textContent=chatAssetDataUnavailable(requestLanguage);return;}
  const bareEquity=!!selectedAsset.symbol&&!selectedAsset.researchOnly&&!giftOnly&&!extra.retryPayload&&!extra.newsArticleId&&!extra.image&&
   /^(?:[A-Z]+:)?[A-Z][A-Z0-9.\-]{0,10}$/iu.test(topicText)&&!selectedAsset.symbol.startsWith('COINLORE:')&&sameChatAsset(topicText,selectedAsset.symbol);
  const technicalRequest=bareEquity||tradeTopic&&(cryptoEntry||selectedAsset.symbol||loaded&&loaded.symbol===normSymbol())&&!extra.retryPayload;
  const assetHistory=selectedAsset.researchOnly&&selectedAsset.followup?conversation.filter(turn=>turn?.role==='user'&&typeof turn.content==='string'&&questionAssetResolution(turn.content).symbol===selectedAsset.symbol&&publicMarketResearchEligible(turn.content)).slice(-1).map(({role,content})=>({role,content})):[];
  const correctionHistory=publicResearchHistory(question,conversation);
  const correctionResearch=!extra.newsArticleId&&!extra.image&&publicMarketCorrectionIntent(question)&&
   (correctionHistory.length>0||publicMarketResearchEligible(question));
  const ownerWeb=authState.ownerHostedSearch===true&&(preparedPayload?preparedPayload.webSearch===true:$("chatWebSearch")?.checked===true);
  discovery=!cryptoEntry&&!correctionResearch&&!extra.newsArticleId&&resolveDiscoveryContext(stockDiscoveryIntent(intentQuestion),conversation,intentQuestion);
  if(!discovery&&!extra.newsArticleId&&!extra.retryPayload&&['ambiguous','unknown'].includes(selectedAsset.status)){
   ask.pendingAssetChoice=selectedAsset.status==='ambiguous'?{...selectedAsset,epoch}:null;
   waiting.textContent=chatAssetClarification(selectedAsset,requestLanguage);return;
  }
  if(ask.pendingAssetChoice?.epoch===epoch&&ask.pendingAssetChoice&&!extra.retryPayload&&!extra.newsArticleId){
   if(/שלה|שלו|שלוֹ|\bits\b/iu.test(topicText)&&!questionAssetResolution(topicText).symbol){
    waiting.textContent=chatAssetClarification(ask.pendingAssetChoice,requestLanguage);return;
   }
   ask.pendingAssetChoice=null;
  }
  broadMarket=selectedAsset.researchOnly===true||correctionResearch||ownerWeb&&!cryptoEntry||!technicalRequest&&!cryptoEntry&&!discovery&&(freshResearch||!extra.newsArticleId&&currentUSMarketIntent(question));
  const stockOpinion=!!selectedAsset.symbol&&/(?:מה דעתך|מה אתה חושב|ו?מה (?:עם|לגבי)|\b(?:what do you think|what about|your opinion|your take)\b)/iu.test(intentQuestion);
  const currentStockReference=/(?:מניה (?:הזו|הזאת|הנוכחית)|\b(?:this stock|that stock|current stock)\b)/iu.test(intentQuestion);
  const bareCrypto=/^(?:(?:COINLORE:)?(?:BTC|ETH)(?:[-/]?USD)?|ה?ביטקוין|bitcoin|ethereum|אתריום)$/iu.test(intentQuestion.trim());
  textResearch=giftOnly||contextualIssuer||!technicalRequest&&!cryptoEntry&&!bareCrypto&&!extra.newsArticleId&&!extra.image&&!discovery&&!broadMarket&&!stockOpinion&&!currentStockReference&&!selectedAsset.followup&&publicMarketResearchEligible(intentQuestion);
  if(!broadMarket&&!discovery&&!extra.retryPayload&&!extra.newsArticleId&&!cryptoEntry&&journalIntent(question)){
   waiting.textContent='טיוטה ליומן המסחר';
   const answer='נפתחה טיוטת עסקה לבדיקה. השמירה מתבצעת רק בכפתור השמירה בטיוטה.';
   conversation.push({role:'user',content:question},{role:'assistant',content:answer});chatHistory.complete(conversation);conversation=conversation.slice(-400);
   mountJournalDraft(waiting,question);
   return;
  }

  let command=!entryFollow&&(!cryptoEntry||/(?:הוסף|תוסיף|סמן|צייר|תצייר|draw|add )/iu.test(intentQuestion))&&!giftOnly&&!discovery&&!broadMarket&&!extra.retryPayload&&!extra.newsArticleId?parseChartCommand(intentQuestion,{currentSymbol:normSymbol()}):null;
  if(selectedAsset.symbol&&(command?.unresolvedSymbol||command?.recognized&&!command.actions.some(a=>a.type==='symbol'&&sameChatAsset(a.symbol,selectedAsset.symbol))))command=parseChartCommand(intentQuestion,{currentSymbol:normSymbol(),requestedSymbol:selectedAsset.symbol});
  if(command?.unresolvedSymbol||command?.recognized&&!command.actions.length&&/לא לבצע פעולה/.test(command.message||'')){waiting.textContent=command.message||'לא בוצע שינוי בגרף.';return;}
  const requestedAsset=!broadMarket&&!textResearch&&!discovery&&!extra.newsArticleId&&!extra.retryPayload?selectedAsset.symbol:null;
  const assetChanged=requestedAsset&&!sameChatAsset(requestedAsset,normSymbol());
  if(!command?.actions?.some(a=>a.type==='symbol')&&(assetChanged||requestedAsset&&!hasAnalysisCandles(loaded,normSymbol(),$('marketInterval').value))){
   waiting.textContent='טוען נתונים של '+requestedAsset+' לשאלה הנוכחית…';
   const switched=await runChatActions([{type:'symbol',symbol:requestedAsset}],{signal:activeController.signal,epoch});
   chartActionsCompleted=switched.changed===true;
   localReceipt=switched.messages?.join('\n')||'';
   if(epoch!==conversationEpoch)return;
   if(!hasAnalysisCandles(loaded,normSymbol(),$('marketInterval').value))throw Error('לא התקבלו נתונים למניה שהתבקשה; לא ייעשה שימוש בנתוני המניה הקודמת.');
   document.querySelector?.('[data-tab="chat"]')?.click();
  }
  if(command?.recognized&&command.actions.length){
   const result=command.actions.length?await runChatActions(command.actions,{signal:activeController.signal,epoch}):{messages:[]};
   chartActionsCompleted=chartActionsCompleted||result.changed===true;
   commandLoadAttempted=result.dataLoadAttempted===true;
   if(epoch!==conversationEpoch)return;
   const answer=[command.message,...result.messages].filter(Boolean).join('\n');
   localReceipt=answer||'לא זוהתה פעולה לביצוע. נסה לציין סימול וכלי גרף.';
   waiting.textContent='מכין ניתוח לגרף שנבחר…';
   const wantsAnalysis=technicalRequest||/(?:תנתח|נתח|ניתוח|תסביר|הסבר|למה|מדוע|האם|מה דעתך|analy[sz]e|analysis|explain|why)/iu.test(intentQuestion);
   // Conceptual explanations can proceed without candles. Actual chart
   // analysis below must have matching data before contacting the model.
   if(!wantsAnalysis&&!((cryptoEntry||bareCrypto)&&loaded?.source==='CoinLore')){
    renderChatReply(waiting,{before:localReceipt,answer:''});
    const chartContext={symbol:normSymbol(),source:loaded?.symbol===normSymbol()?loaded.source:'none',interval:loaded?.interval,receivedAt:loaded?.receivedAt};
    conversation.push({role:'user',content:question,chartContext},{role:'assistant',content:localReceipt,uiReceipt:true,chartContext});chatHistory.complete(conversation);conversation=conversation.slice(-400);
    setAiStatus(result.changed?'תוצאת כלי הגרף מוצגת בשיחה.':'לא בוצע שינוי בגרף; הפרטים מופיעים בשיחה.');
    return;
   }
   waiting.textContent='מכין תשובה לשאלה שלך…';
  }
  if(authState.enabled&&!authState.authenticated)throw Object.assign(Error("יש להיכנס לחשבון כדי לקבל תשובת AI. השאלה שלך נשמרה."),{code:'sign_in_required'});
  const analyzeChart=!textResearch&&!discovery&&!broadMarket&&!extra.retryPayload&&!extra.newsArticleId&&(technicalRequest||cryptoEntry||requestsChartAnalysis(intentQuestion,{command}));
  if(analyzeChart||entryFollow&&cryptoEntry){
   if(!hasAnalysisCandles(loaded,normSymbol(),$('marketInterval').value)){
    if(commandLoadAttempted)throw Error('אין עדיין נרות תואמים לניתוח. טעינת הנתונים לא הצליחה; לא נשלחה בקשה למודל.');
    waiting.textContent='טוען את נרות הגרף לפני הניתוח…';
    await loadMarketData({fromChat:true,signal:activeController.signal,isCurrent:()=>epoch===conversationEpoch});
   }
   if(epoch!==conversationEpoch)return;
   if(activeController.signal.aborted)throw new DOMException('Cancelled','AbortError');
   if(!hasAnalysisCandles(loaded,normSymbol(),$('marketInterval').value))throw Error('לא התקבלו נרות תואמים לגרף הנבחר; לא נשלחה בקשה למודל.');
   localReceipt=[localReceipt,'הגרף של '+loaded.symbol+' מוכן: '+(loaded.context.bars||loaded.bars?.length)+' נרות בשרת · '+loaded.source+' · '+loaded.interval+' · נר אחרון: '+loaded.context.date+'.'].filter(Boolean).join('\n');
  }
  const learningQuestion=isLearningQuestion(intentQuestion);
  const context=broadMarket||textResearch||discovery||learningQuestion&&!technicalRequest&&!cryptoEntry?null:currentContext();
  const activeData=context&&loaded?.symbol===normSymbol()?loaded:null;
  if(activeData?.source==='CoinLore'&&authState.authenticated&&!giftOnly&&!extra.image&&!extra.newsArticleId&&!recovery&&
    (cryptoEntry||stockOpinion||bareCrypto||/ת?נתח|ניתוח|מה אתה חושב|מה דעתך|analy[sz]e|analysis|your opinion/iu.test(intentQuestion))&&
    hasAnalysisCandles(activeData,normSymbol(),$('marketInterval').value)){
   if(verifiedCrypto?.data!==activeData||verifiedCrypto.id!==authState.memberId||Date.now()-Date.parse(activeData.receivedAt)>900000){
    await loadMarketData({fromChat:true,signal:activeController.signal,isCurrent:()=>epoch===conversationEpoch});
   }
   if(epoch!==conversationEpoch||activeController.signal.aborted)return;
   if(loaded&&loaded.symbol===activeData.symbol&&loaded.interval===activeData.interval&&loaded===verifiedCrypto?.data&&verifiedCrypto.id===authState.memberId){
    const report=localCryptoReadout(loaded,requestLanguage,question);
    if(report){
     waiting.textContent=report;
     const chartContext={symbol:loaded.symbol,source:'CoinLore',interval:loaded.interval,receivedAt:loaded.receivedAt};
     conversation.push({role:'user',content:question,chartContext},{role:'assistant',content:'Local chart summary · '+loaded.symbol,uiReceipt:true,chartContext});
     chatHistory.complete(conversation);conversation=conversation.slice(-400);
     setAiStatus(requestLanguage==='he'?'ניתוח טכני מקומי · ללא חיוב AI':'Local technical analysis · No AI charge');
     return;
    }
   }
  }
  if(cryptoEntry){
   waiting.textContent='אין מספיק נרות יומיים תקינים לחישוב נקודת כניסה ב־'+(loaded?.symbol||selectedAsset.symbol)+'. יש לרענן את הגרף.';
   return;
  }
  let allowIntrinioHistory=false;
  // The server independently enforces this gate. Check before screenshots or
  // payload preparation so an unavailable analysis has a useful local result.
  if(!broadMarket&&(activeData?.source==='Intrinio'||preparedPayload?.source==='Intrinio'||preparedPayload?.useServerIntrinio===true)){
   const policy=(await providerFeed.get()).intrinio;
   allowIntrinioHistory=policy.aiAnalysisEnabled===true;
   if(epoch!==conversationEpoch)return;
   if(activeController.signal.aborted)throw new DOMException('Cancelled','AbortError');
   if(policy.aiAnalysisEnabled!==true){
    waiting.textContent=(localReceipt?localReceipt+'\n\n':'')+'ניתוח AI של נתוני Intrinio עדיין אינו פעיל: ממתינים לאישור הספק להעברת הנתונים למודל חיצוני. לא נשלחה בקשה למודל.\n\nאפשר לצפות בגרף, להוסיף ממוצעים ולסמן תמיכות והתנגדויות באמצעות הכלים המקומיים. אלה נתוני סוף יום, לא מחיר חי.';
    if(activeData){const open=document.createElement('button');open.type='button';open.textContent='הצג את הגרף שנטען';open.addEventListener('click',()=>window.dispatchEvent(new Event('asaf:chart-actions')));waiting.append(open)}
    setAiStatus('נתוני הגרף זמינים; ניתוח AI של Intrinio ממתין לאישור הספק.');
    return;
   }
  }
  if(analyzeChart)window.dispatchEvent(new Event('asaf:chart-actions'));
  code=authState.enabled?"":sessionStorage.getItem(freeAiAccessKey)||"";
  if(!authState.enabled&&!code){
   code=prompt("הכנס קוד גישה פרטי ל-AI החינמי (לא API key):")||"";
   if(!code)throw Error("כדי לקבל תשובות AI אמיתיות, יש להפעיל חיבור OpenRouter החינמי ב-Netlify ולהכניס קוד גישה.");
  }
  if(!authState.enabled&&code.length<24)throw Error("קוד הגישה הפרטי ל-AI חייב לכלול לפחות 24 תווים");
  const candidate=textResearch||broadMarket||discovery?null:chartAttachment({manual:extra.image||null,auto:$('chatAutoChart')?.checked===true&&/(?:תמונה|צילום|מה רואים|\b(?:image|screenshot|visual)\b)/iu.test(question),hasMatchingData:!!activeData,snapshot:()=>{if(activeData?.presentation==='server-raster')return localChart.snapshot();if($('localChartCanvas').getBoundingClientRect().width<1)return lastVisibleChart?.symbol===activeData.symbol&&lastVisibleChart?.bars===activeData.bars?lastVisibleChart.image:null;return localChart.snapshot()}});
  if(candidate)image=await shrinkImage(candidate);
  if(epoch!==conversationEpoch)return;
  if(activeController.signal.aborted)throw new DOMException('Cancelled','AbortError');
  preparedPayload=preparedPayload||(giftOnly?{requestId:extra.requestId,message:question,language:requestLanguage}: {
    requestId:extra.requestId,
    message:question,
    language:requestLanguage,
    chartControl:!discovery&&!broadMarket&&!extra.newsArticleId&&!localReceipt&&requestsChartControl(intentQuestion),
    chartRevision,
    chartToolReceipt:localReceipt,
    symbol:broadMarket||textResearch||discovery?'':activeData?.symbol||normSymbol(),
    source:activeData?.source||"none",
    interval:activeData?.interval||$('marketInterval').value||"1day",
    receivedAt:activeData?.receivedAt||null,
    useServerMarket:activeData?.source==="Twelve Data",
    ...(activeData?.scannerContext?{scannerContext:activeData.scannerContext}:{}),
    useServerCrypto:activeData?.source==="CoinLore",
    useServerIntrinio:activeData?.source==="Intrinio",
    includeNews:extra.newsArticleId?true:$("chatIncludeNews")?.checked===true,
    newsArticleId:extra.newsArticleId||null,
    webSearch:$("chatWebSearch")?.checked===true,
    bars:recentAIBars(activeData?.bars),
    chartSettings:activeData?localChart.settings():null,
    image,
    history:selectConversationMessages(historyForModel(conversation,{allowIntrinio:allowIntrinioHistory}),question)
  });
  // Model time starts only after authentication and chart preparation finish.
  clearTimeout(requestTimeout);
  requestTimeout=setTimeout(()=>{timedOut=true;activeController.abort()},65000);
  if(!giftOnly&&(broadMarket||discovery)&&!extra.retryPayload){
   preparedPayload={requestId:extra.requestId,message:question,language:requestLanguage,webSearch:ownerWeb&&!freshResearch&&!correctionResearch,...(assetHistory.length?{history:assetHistory}:correctionResearch?{history:correctionHistory}:discovery?.more?{history:selectConversationMessages(historyForModel(conversation),question)}:{})};
   localReceipt='';
  }
  }
  if(requestState)requestState.textContent=preparedPayload.webSearch?'מחפש מקורות באינטרנט ומכין תשובה…':'הנתונים נשלחו — ממתין לניתוח…';
  slowNotice=setTimeout(()=>{if(epoch===conversationEpoch&&!activeController.signal.aborted&&requestState)requestState.textContent='המודל עדיין מעבד את הבקשה. אפשר להמתין או לבטל; אין צורך לשלוח שוב.'},20000);
  chatRequests.remember(preparedPayload,authState.memberId);
  }
  let response=recovery
   ?await fetch('/.netlify/functions/chat-request?id='+encodeURIComponent(recovery.id)+'&language='+encodeURIComponent(requestLanguage),{signal:activeController.signal,cache:'no-store'})
   :await fetch("/.netlify/functions/free-chat",{method:"POST",signal:activeController.signal,headers:{"Content-Type":"application/json",...(!authState.enabled?{"x-asaf-free-ai-code":code}:{})},body:JSON.stringify(preparedPayload)});
  if(response.status===428){
   const quote=await response.clone().json();
   if(quote.code!=='credit_consent_required'||!Number.isInteger(quote.maxCredits)||quote.maxCredits<1||quote.maxCredits>10)throw Error('Invalid credit quote');
   // Pressing Send submits the request directly, including its validated
   // credit allowance, without a second browser confirmation.
   preparedPayload.creditConsent=quote.maxCredits;
   response=await fetch('/.netlify/functions/free-chat',{method:'POST',signal:activeController.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(preparedPayload)});
  }
  let data;try{data=await response.json()}catch(error){
   if(error.name==='AbortError')throw error;
   const limited=chatThrottleDisplay(response.status,null,preparedPayload.language);if(limited)throw Error(limited);
   throw Error(response.ok?'התקבלה תשובה לא תקינה משירות ה-AI. השאלה נשמרה; אפשר לנסות שוב.':'שירות ה-AI החזיר שגיאת חיבור (HTTP '+response.status+'). השאלה נשמרה; אפשר לנסות שוב.');
  }
  if(data?.request&&['completed','failed'].includes(data.request.state)||response.ok&&data?.answer)chatRequests.resolve(preparedPayload.requestId,authState.memberId);
  if(data?.code==='chat_request_not_found'){
   if(preparedPayload.requestStatusOnly)preparedPayload=null;
   throw Object.assign(Error((chatPresentationCopy[requestLanguage]||chatPresentationCopy.en).missingDelivery),{requestNotFound:true});
  }
  if(response.status===402){const billingError=subscriptionAccessError(response,data);if(billingError)throw billingError;if(data?.code==='credits_exhausted')showCreditPlans();}
  if(!response.ok){
   // A provider response without usable citations is final. Never advertise
   // a status check for a finished owner request, or retry it automatically.
   if(data?.code==='owner_web_no_citations'&&!data.request){
    chatRequests.resolve(preparedPayload.requestId,authState.memberId);
    preparedPayload={...preparedPayload,requestId:undefined};
   }
   if(data?.code==='market_context_required'){
    chatRequests.resolve(preparedPayload.requestId,authState.memberId);
    waiting.textContent=data.error;
    return;
   }
   if(response.status===401)sessionStorage.removeItem(freeAiAccessKey);
   const creditError=data?.code==='credits_exhausted'&&typeof data.error==='string'?window.asafTranslate?.(data.error):null;
   if(response.status>=400&&response.status<500&&!data?.request&&response.status!==409)chatRequests.resolve(preparedPayload.requestId,authState.memberId);
   if(data?.error?.includes?.('עותק הנתונים בשרת השתנה')&&!recovery&&preparedPayload?.useServerMarket===true&&loaded?.source==='Twelve Data'
     &&preparedPayload.symbol===loaded.symbol&&preparedPayload.interval===loaded.interval&&preparedPayload.chartRevision===chartRevision
     &&normSymbol()===loaded.symbol&&$('marketInterval').value===loaded.interval&&epoch===conversationEpoch&&!preparedPayload.requestStatusOnly){
    // Restore only the chart. Never repeat a paid chat request automatically.
    await loadMarketData({fromChat:true,cachedOnly:true,signal:activeController.signal,isCurrent:()=>epoch===conversationEpoch});
    chatRequests.resolve(preparedPayload.requestId,authState.memberId);
    preparedPayload=null;
    throw Error('הגרף התעדכן מהשרת. בדוק את הגרף ושלח שוב את השאלה לניתוח לפי הנתונים החדשים.');
   }
   const failure=Object.assign(Error(chatThrottleDisplay(response.status,data?.code,preparedPayload.language)||creditError||data?.error||"חיבור ה-AI נכשל (HTTP "+response.status+")"),{requestState:data?.request?.state});
   if(failure.requestState==='failed')preparedPayload={...preparedPayload,requestId:undefined};
   throw failure;
  }
  if(data.credits?.charged>0)window.dispatchEvent(new Event('asaf:credits'));
  if(data.credits?.remaining===0)showCreditPlans();
  if(epoch!==conversationEpoch)return;
  if(!data.answer)throw Error("לא התקבלה תשובה מהמודל");
  if(!authState.enabled)sessionStorage.setItem(freeAiAccessKey,code);
  const followAnswer=isChatNearBottom(log);
  waiting.translate=false;waiting.dir='auto';
  const chartChanged=!preparedPayload.compareRefs&&(!!recovery||data.request?.replayed===true||!freshResearch&&!textResearch&&!broadMarket&&!discovery&&(preparedPayload.symbol!==normSymbol()||preparedPayload.chartRevision!==chartRevision));
  let suffix='';
  if(data.historyRestricted)suffix+='\n\nהשיחה הקודמת לא צורפה לתשובה זו כי היא כוללת נתוני ספק שטרם אושרו לשימוש ב-OpenAI. אפשר לפתוח שיחה חדשה.';
  if(chartChanged)suffix+='\n\nשים לב: זו תשובה על צילום הנתונים שנשלח. הגרף השתנה בזמן ההמתנה; הניתוח אינו מתייחס לתצוגה החדשה.';
  if(Array.isArray(data.actions)&&data.actions.length){
   if(chartChanged)suffix+='\nלא בוצעו כלים: המניה או נתוני הגרף השתנו מאז שליחת הבקשה. שלח בקשה חדשה על הגרף הנוכחי.';
   else{try{const execution=await runChatActions(data.actions,{signal:activeController.signal,epoch});if(epoch!==conversationEpoch)return;chartActionsCompleted=chartActionsCompleted||execution.changed===true;localReceipt=[localReceipt,...execution.messages].filter(Boolean).join('\n');}catch(error){if(error.name==='AbortError'||error.subscriptionRequired)throw error;suffix+='\nלא ניתן לבצע את פעולות הגרף. נסה שוב.';}}
  }
  const scenarioText=data.tradeScenario?compactEntryStopText(data.tradeScenario,data.responseLanguage||preparedPayload.language):'';
  const hosted=['owner-hosted-search','market-hosted-search'].includes(data.webSearch?.kind);
  const citationSources=hosted?cleanCitationSources(data.webSearch.sources):[];
  const modelAnswer=chatAnswerText(withoutScenarioText(data.answer,data.tradeScenario,data.responseLanguage||preparedPayload.language),{inlineCitations:citationSources.length>0});
  const replyParts={before:localReceipt,answer:modelAnswer,after:suffix,...(citationSources.length?{citationSources}:{})};
  const translate=window.asafTranslate|| (text=>text);
  const completedAnswer=localizedChatReply({...replyParts,before:''},translate)+(scenarioText?'\n\n'+scenarioText:'');
  renderChatReply(waiting,replyParts);
  if(data.tradeScenario)appendScenario(waiting,data.tradeScenario);

  conversation.push({role:"user",content:question,chartContext:{symbol:preparedPayload.symbol,source:broadMarket||discovery?data.source:preparedPayload.source,interval:preparedPayload.interval,receivedAt:preparedPayload.receivedAt}},{role:"assistant",content:completedAnswer,responseLanguage:data.responseLanguage||preparedPayload.language,...(citationSources.length?{citationSources}:{}),...(localReceipt?{toolReceipt:localReceipt}:{}),...(data.tradeScenario?{tradeScenario:data.tradeScenario}:{}),chartContext:{symbol:preparedPayload.symbol,source:broadMarket||discovery?data.source:preparedPayload.source,interval:preparedPayload.interval,receivedAt:preparedPayload.receivedAt}});
  chatHistory.complete(conversation);conversation=conversation.slice(-400);
  if(data.analysisContext){const sourceDetails=document.createElement('details'),sourceSummary=document.createElement('summary');sourceSummary.textContent=(chatPresentationCopy[languageCode(document.documentElement.lang)]||chatPresentationCopy.en).details;sourceDetails.append(sourceSummary);waiting.append(sourceDetails);const receipt=document.createElement('p');receipt.className='chat-analysis-receipt';receipt.dir='auto';const source=analysisReceipt(data.analysisContext);receipt.textContent=window.asafTranslate?.(source)||source;analysisReceipts.set(receipt,source);sourceDetails.append(receipt);
   const volume=data.analysisContext.volumeComparison;
   if(volume?.status==='unverifiable'||volume?.coverage==='partial'){
    const disclosure=document.createElement('p');disclosure.className='chat-analysis-receipt';
    const label=volume.status==='unverifiable'?'לא ניתן לאמת מחזור השוואתי ל־20 ימי המסחר הקודמים':'מחזור חלקי בלבד; אינו מספיק לאימות תנאי המחזור';
    disclosure.textContent=window.asafTranslate?.(label)||label;sourceDetails.append(disclosure);
   }
  }
  if(followAnswer){if(data.tradeScenario&&waiting.getBoundingClientRect&&log.getBoundingClientRect)log.scrollTop+=waiting.getBoundingClientRect().top-log.getBoundingClientRect().top;else log.scrollTop=log.scrollHeight;}
  else log.chatViewport?.notify(waiting);
  pendingImage=null;
  if(imageInput)imageInput.value="";
  if(imageStatus)imageStatus.textContent=image?"התמונה נשלחה עם ההודעה. התמיכה החזותית תלויה במודל שנבחר.":"נתוני הגרף הפתוח מצורפים אוטומטית כשיש נתונים תואמים.";
  const aiStatusBase=data.answerMode==='verified-data'?(data.recoveryStatus||'✓ סיכום נתונים מאומתים · ניתוח AI לא הושלם'):data.provider==='openai'?'✓ AI שיחתי מחובר · OpenAI · '+data.model+' · נתוני שוק לפי מקור/תאריך':'✓ AI שיחתי מחובר · openrouter/free · ללא חיוב טוקנים · נתוני שוק לפי מקור/תאריך';
  setAiStatus(aiStatusBase+(data.ownerChatNoAppCredits===true?' · גישת בעלים: ללא ניכוי קרדיטים באתר':''));
 }catch(e){
  if(epoch!==conversationEpoch)return;
  if(e.subscriptionRequired){
   waiting.textContent=window.asafTranslate?.(e.message)||e.message;
   if(!message.value.trim()){message.value=question;message.dispatchEvent(new Event('input'))}
   const plans=document.createElement('a');plans.href='/subscription.html';plans.textContent=window.asafTranslate?.('ניהול המנוי')||'ניהול המנוי';waiting.append(plans);
   setAiStatus(window.asafTranslate?.('תקופת הניסיון הסתיימה. בחר מסלול להמשך השימוש.')||'תקופת הניסיון הסתיימה. בחר מסלול להמשך השימוש.');
   globalThis.location?.assign('/subscription.html');
   return;
  }
  const failureMessage=e.name==="AbortError"?(timedOut?"הזמן להמתנה לתשובה הסתיים.":"הבקשה בוטלה."):e.message;
  const partialResult=chartActionsCompleted?(chatPresentationCopy[requestLanguage]||chatPresentationCopy.en).partialAnalysis:'';
  renderChatReply(waiting,{before:localReceipt,answer:'⚠️ '+[partialResult,window.asafTranslate?.(failureMessage)||failureMessage].filter(Boolean).join(' ')});
  // An uncertain request remains recoverable across a reload. Re-entering the
  // same question checks that request before preparing another analysis.
  if(!message.value.trim()){message.value=question;message.dispatchEvent(new Event('input'))}
  const recovery=document.createElement('p');
  const pendingRequest=chatRequests.find(authState.memberId,question);
  recovery.textContent=pendingRequest?chatRequestCopy('recovery',requestLanguage):!extra.newsArticleId&&publicMarketFreshIntent(question)?(requestLanguage==='he'?'השאלה נשמרה בטיוטה. אפשר לנסות שוב מאוחר יותר.':'Your question is saved. You can try again later.'):(extra.newsArticleId?'כדי לנסות שוב עם אותה כותרת, פתח אותה מחדש בלשונית החדשות. ':'')+'השאלה נשמרה כאן. לפני שליחה מחדש, בדוק את המניה, הגרף והנתונים המצורפים; ההודעה הבאה תשתמש בבחירה הנוכחית.';
  waiting.append(recovery);
  const dailyRecovery=e.code==='chart_interval_unsupported'&&!preparedPayload&&!pendingRequest&&$('marketInterval').value!=='1day';
  if(dailyRecovery){
   const daily=document.createElement('button');daily.type='button';
   const translate=window.asafTranslate||(text=>text);
   daily.textContent=translate('הצג גרף')+' · '+translate('יומי');
   daily.className='chat-daily-chart-recovery';
   daily.addEventListener('click',()=>{
    if(chatBusy||$('marketFetch').disabled)return;
    const interval=$('marketInterval');
    if(interval.value!=='1day'){interval.value='1day';interval.dispatchEvent(new Event('change'))}
    document.querySelector('[data-tab="charts"]').click();
    interval.focus();
    if(!hasAnalysisCandles(loaded,normSymbol(),'1day'))$('marketFetch').click();
   });
   waiting.append(daily);
  }
  const edit=document.createElement('button');edit.type='button';edit.textContent='העתק את השאלה לעריכה';
  edit.addEventListener('click',()=>{if(message.value.trim()&&message.value.trim()!==question){if(!window.confirm('להחליף את הטיוטה הנוכחית בשאלה הזו?'))return}message.value=question;message.dispatchEvent(new Event('input'));message.focus()});
  waiting.append(edit);
  const retry=document.createElement('button');retry.type='button';
  retry.textContent=pendingRequest&&!e.requestNotFound?chatRequestCopy('check',requestLanguage):preparedPayload||pendingRequest?chatRequestCopy('retry',requestLanguage):'נסה שוב בבחירה הנוכחית';
  retry.addEventListener('click',()=>{if(chatBusy)return;const {checkRequest,retryPayload,resendRequest,requestId,...next}=extra;ask(question,{...next,...(preparedPayload?{retryPayload:preparedPayload}:{}),...(pendingRequest?e.requestNotFound?{resendRequest:true,requestId:pendingRequest.id}:{checkRequest:pendingRequest}:{})})});
  if(!dailyRecovery)waiting.append(retry);
  if(e.code==='sign_in_required'){
   const login=document.createElement('button');login.type='button';login.textContent='פתח התחברות';
   login.addEventListener('click',()=>document.querySelector('.terminal-account-button')?.click());waiting.append(login);
  }
  setAiStatus("החיבור ל-AI אינו פעיל או נחסם — התשובה לא הוחלפה בטקסט מוכן.");
 }finally{
  clearTimeout(requestTimeout);
  clearTimeout(slowNotice);
  if(epoch===conversationEpoch){chatBusy=false;requestController=null;requestInvalidated=null;submitButton.disabled=false;if($('cancelChat'))$('cancelChat').disabled=true;if(requestState)requestState.textContent='';}
 }
}
$('clearConversation')?.addEventListener('click',()=>{
 if(!chatHistory.newConversation())return;
 resetRequest({clearHistory:true});log.replaceChildren();if(imageStatus)imageStatus.textContent='נתוני הגרף הזמינים מצורפים אוטומטית.';say('bot','שיחה חדשה. נתוני הגרף שנבחרו נשארו זמינים.');
});
$('exportConversation')?.addEventListener('click',()=>{
 const text=[...log.querySelectorAll('.bubble')].map(el=>(el.classList.contains('user')?'אתה: ':'ASAF AI: ')+el.textContent).join('\n\n');
 const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download='asaf-conversation.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
window.addEventListener('asaf:open-provider-chart',event=>{const symbol=String(event.detail?.symbol||'');if(!/^[A-Z0-9][A-Z0-9._-]{0,19}$/.test(symbol))return;chartSymbol.value=symbol;chartSymbol.dispatchEvent(new Event('input'));$('marketInterval').value='1day';$('marketInterval').dispatchEvent(new Event('change'));loadMarketData({scannerContext:event.detail?.scannerContext}).catch(e=>{if(e.name!=='AbortError')marketStatus.textContent=e.message});});
window.addEventListener('asaf:load-dataset',event=>{
 const data=event.detail;if(data?.source==='Twelve Data')return;if(!data||!['Twelve Data','CoinLore'].includes(data.source)||data.source==='CoinLore'&&data.internalResearchOnly!==true||!Array.isArray(data.bars))return;
 const symbol=String(data.symbol||'').toUpperCase().replace(/[^A-Z0-9:._-]/g,'').slice(0,30);
 try{let bars=data.bars.slice(-CHART_HISTORY_LIMIT);if(data.source==='CoinLore'&&(cryptoResearchSymbol(symbol)!==symbol||!cryptoIntervals.has(data.interval)))throw Error('סימול הקריפטו או טווח הזמן אינם נתמכים.');
 const interval=['intraday','1min','5min','15min','30min','1h','1day','1week','1month'].includes(data.interval)?data.interval:'1day',meta={source:data.source,interval,receivedAt:data.receivedAt||null,...marketSnapshotMetadata(data),...(data.source==='CoinLore'?{internalResearchOnly:true,coverage:data.coverage||'CoinLore aggregated crypto data',quote:data.quote,latestBarMayBePartial:data.latestBarMayBePartial===true}:{})};const checked=prepareAnalysisCandles(bars,{...meta,minBars:21});bars=checked.bars;if(checked.quality)Object.assign(meta,{dataQuality:checked.quality,barPolicy:'previous-daily-sessions',latestBarMayBePartial:false});const context=datasetContext(symbol,bars,meta);
 chartRevision++;resetRequest();chartSymbol.value=symbol;$('activeSymbol').textContent=symbol;loaded={symbol,bars,context,...meta};if(Array.from($('marketInterval').options||[]).some(option=>option.value===interval))$('marketInterval').value=interval;localChart.setData(symbol,bars);try{if(data.source==='Intrinio')sessionStorage.removeItem(key);else sessionStorage.setItem(key,JSON.stringify({symbol,bars,...meta}))}catch{}
 renderStatus();datasetReady();status.textContent='נתוני '+symbol+' נטענו לגרף ולצ׳אט.';
 }catch(e){status.textContent=e.message}
});
$("forgetFreeAiCode")?.addEventListener("click",()=>{
 sessionStorage.removeItem(freeAiAccessKey);
 resetRequest({clearHistory:true});
 setAiStatus("קוד הגישה הפרטי נשכח; יידרש בכניסה הבאה.");
});
$("offlineAnalysis")?.addEventListener("click",()=>{
 const context=currentContext();
 if(loaded?.presentation==='server-raster'){say("bot","החישובים עבור נתוני Twelve Data מתבצעים בשרת. בקש ניתוח בצ׳אט.");return;}
 say("bot","🧮 ניתוח מתמטי מקומי (ללא AI):\\n"+answerStockQuestion("תנתח את הגרף ואת המגמה",context));
});
const lastFetchBySymbol=new Map();
const providerFeed=createMarketFeedClient({onChange:({intrinio,publicMarket})=>{
 const option=$('marketAutoRefresh');if(option)option.disabled=!publicMarket.enabled;if(authState.enabled)$('marketForgetCode').hidden=true;
 if(intrinio.enabled&&!publicMarket.enabled){
  $('marketProviderTitle').textContent='Intrinio · ניסיון פנימי למנהל';
  $('marketProviderDescription').textContent='נרות יומיים קודמים של מניות ארה״ב, מותאמים לפיצולים ולדיבידנדים. הטעינה ידנית ובחשבון בעל הפרויקט בלבד; אלה נתוני סוף יום, לא מחיר חי.';
  $('marketProviderScope').textContent=intrinio.aiAnalysisEnabled?'ניתוח AI של נתוני Intrinio מופעל למנהל, בכפוף לזמינות השירות.':'הגרף והאינדיקטורים המקומיים זמינים לאחר טעינה. העברת נתוני Intrinio למודל AI חיצוני עדיין כבויה.';
 }else if(publicMarket.enabled){
  $('marketProviderTitle').textContent=publicMarket.privateTrial?'Twelve Data · ניסיון פרטי לחשבון שלך':'Twelve Data · חיבור נתוני שוק';
  $('marketProviderScope').textContent=publicMarket.privateTrial?'בדיקה פנימית לבעל החשבון בלבד. נפח תוך־יומי חלקי; הסורק משתמש בנפח סוף יום. אין להציג או לשתף את נתוני הניסיון עם לקוחות.':'היכנס לחשבון וטען נתונים. מקור הנתונים ומועד הנר האחרון יוצגו לאחר טעינה מוצלחת.';
 }
 if(!loaded)marketStatus.textContent=!authState.authenticated?'חיפוש המניות זמין. להצגת תמונת גרף, היכנס לחשבון בעל הרשאת נתונים.':intrinio.enabled&&!publicMarket.enabled?'Intrinio מוגדר · היכנס כמנהל ובחר מניה בטווח יומי. זמינות הנתונים תיבדק בטעינה.':publicMarket.enabled?'Twelve Data מוגדר · טען גרף לאימות.':'נתוני מניות טרם הופעלו. ממתינים להגדרת ספק מורשה.';
}});
const refreshProviderFeed=()=>providerFeed.refresh(JSON.stringify([authState.enabled,authState.authenticated,authState.memberId]));
window.addEventListener('asaf:auth',refreshProviderFeed);
refreshProviderFeed();
async function loadMarketData({fromChat=false,signal,isCurrent=()=>true,scannerContext=null,cachedOnly=false}={}){
 const revision=(loadMarketData.revision||0)+1;loadMarketData.revision=revision;
 const current=()=>isCurrent()&&loadMarketData.revision===revision;
 const requested=normSymbol(),crypto=cryptoResearchSymbol(requested),symbol=crypto||requested;
 if(!symbol)throw Error("נא להזין סימול מניה תחילה.");
 const interval=$("marketInterval").value,fetchKey=symbol+"|"+interval;
 if(crypto&&!cryptoIntervals.has(interval))throw Object.assign(Error('בניסוי הקריפטו זמין טווח 1day בלבד. בחר טווח נתמך; הטווח לא שונה אוטומטית.'),{code:'chart_interval_unsupported'});
 if(!crypto)await refreshProviderFeed();
 const {intrinio:intrinioConfig,publicMarket:feed}=crypto?{intrinio:{enabled:false},publicMarket:{enabled:false}}:await providerFeed.get();
 if(symbol.startsWith('TASE:')){
  if(!feed.tase?.enabled)throw Error('מחירים וגרפים לתל אביב ממתינים להפעלת הרשאות נתוני ישראל אצל הספק.');
  if(interval!=='1day')throw Object.assign(Error('נתוני תל אביב זמינים בסוף יום בלבד. בחר 1day.'),{code:'chart_interval_unsupported'});
 }
 const memberMode=authState.enabled,intrinio=!crypto&&memberMode&&!feed.enabled&&intrinioConfig.enabled===true;
 if(cachedOnly&&(crypto||intrinio||!memberMode||!authState.authenticated||!feed.enabled))throw Error('ניתן לשחזר רק תמונת גרף שמורה דרך חיבור החשבון.');
 if(intrinio&&interval!=='1day')throw Object.assign(Error('ניסיון Intrinio תומך כרגע בנרות יומיים בלבד. בחר 1day.'),{code:'chart_interval_unsupported'});
 if(crypto){
  if(!authState.authenticated)throw Error('יש להיכנס לחשבון בעל הפרויקט לפני טעינת נתוני ניסוי הקריפטו.');
 }else{
  if(feed.enabled&&Array.isArray(feed.intervals)&&!feed.intervals.includes(interval))throw Object.assign(Error('טווח הזמן אינו כלול בחיבור הנתונים הנוכחי. בחר טווח נתמך.'),{code:'chart_interval_unsupported'});
  if((memberMode||fromChat)&&!feed.enabled&&!intrinio)throw Error('נתוני השוק טרם חוברו. ממתינים לספק ולאישור רישוי; לא ניתן להציג גרף או לסמן רמות ללא נרות.');
  if(memberMode&&!authState.authenticated)throw Error('יש להיכנס לחשבון לפני טעינת נתונים.');
  if(fromChat&&!memberMode)throw Error('טעינה בצ׳אט זמינה רק דרך חיבור הנתונים של האתר.');
 }
 if(!current()||signal?.aborted)throw new DOMException('Cancelled','AbortError');
 if(crypto&&symbol!==requested){chartSymbol.value=symbol;$('activeSymbol').textContent=symbol;rememberSymbol();}
 const coolingDown=Date.now()-(lastFetchBySymbol.get(fetchKey)||0)<(crypto||memberMode?60000:300000);
 // Restore the server's authorized snapshot when switching back, without a provider refresh.
 if(coolingDown&&fromChat&&!scannerContext&&memberMode&&feed.enabled&&!crypto&&!intrinio)cachedOnly=true;
 if(!scannerContext&&!cachedOnly&&coolingDown)throw Error('הרענון עדיין בהמתנה למכסה. אפשר לרענן בחיבור חשבון לכל היותר פעם בדקה; בחיבור פרטי פעם ב־5 דקות.');
 let passcode=crypto||memberMode?'':sessionStorage.getItem(privateAccessKey);
 if(!crypto&&!memberMode&&!passcode){
  passcode=window.prompt('קוד הגישה הפרטי לנתוני השוק (לא מפתח API):')||'';
  if(!passcode)throw Error('לא הוזן קוד גישה לנתונים.');
 }
 if(!crypto&&!memberMode&&passcode.length<20)throw Error('קוד הגישה חייב להכיל לפחות 20 תווים.');
 marketButton.disabled=true;
 chartLoadState({phase:'loading',hasChart:!!loaded&&loaded.symbol===symbol});
 marketStatus.textContent=crypto?'טוען נרות מ־CoinLore לניסוי מחקר פנימי של בעל הפרויקט…':'מתחבר לספק הנתונים (בקשה מפורשת בלבד)…';
 try{
  let markedRequest;
  if(scannerContext){const selection=JSON.stringify({symbol,interval,scannerContext,language:globalThis.document?.documentElement?.lang||'he'});if(loadMarketData.pendingMarked?.selection!==selection)loadMarketData.pendingMarked={selection,requestId:globalThis.crypto.randomUUID()};markedRequest=loadMarketData.pendingMarked;}
  const response=await fetch(crypto?'/.netlify/functions/crypto-research':intrinio?'/.netlify/functions/intrinio-research':memberMode?'/.netlify/functions/public-market':'/.netlify/functions/market',{
   method:'POST',signal,credentials:'same-origin',headers:{'Content-Type':'application/json',...(!crypto&&!memberMode?{'x-asaf-market-access':passcode}:{})},body:JSON.stringify({symbol,interval,...(crypto||intrinio?{}:{language:globalThis.document?.documentElement?.lang||'he'}),...(scannerContext?{scannerContext,cachedOnly:true,requestId:markedRequest.requestId}:{}),...(cachedOnly?{cachedOnly:true}:{})})
  });
  let result;try{result=await response.json()}catch{throw Error('פונקציית הנתונים החזירה תשובה לא תקינה.');}
  if(markedRequest&&(response.ok||result.request?.state==='failed')&&loadMarketData.pendingMarked===markedRequest)loadMarketData.pendingMarked=null;
  if(result.credits?.charged>0)window.dispatchEvent(new Event('asaf:credits'));
  if(!response.ok){if(response.status===401&&!crypto)sessionStorage.removeItem(privateAccessKey);throw subscriptionAccessError(response,result)||Error(result.error||'קריאת נתונים נכשלה');}
  if(result.presentation!=='server-raster'&&(!Array.isArray(result.bars)||result.bars.length<21))throw Error('התקבלו פחות מ־21 נרות.');
  if(!current()||signal?.aborted)throw new DOMException('Cancelled','AbortError');
  if(normSymbol()!==symbol||$('marketInterval').value!==interval)throw Error('הסימול או טווח הזמן השתנו בזמן הטעינה. שלח בקשה חדשה.');
  if(result.symbol!==(crypto||symbol.startsWith('TASE:')?symbol:symbol.split(':').at(-1)))throw Error('הספק החזיר סימול שונה מהנבחר.');
  if(result.interval!==interval)throw Error('הספק החזיר טווח נרות שונה מהנבחר.');
  if(crypto&&(!Number.isFinite(result.quote?.price)||result.quote.price<=0||result.quote.quoteTime!==null||result.quote.receivedAt!==result.receivedAt))throw Error('ציטוט הקריפטו אינו תקין.');
  if(crypto&&(result.source!=='CoinLore'||result.interval!==interval||result.internalResearchOnly!==true))throw Error('מקור הקריפטו או תחום הניסוי לא אומתו.');
  if(intrinio&&(result.source!=='Intrinio'||result.internalResearchOnly!==true))throw Error('מקור Intrinio לא אומת.');
  if(!crypto&&!intrinio){
   installVentureSnapshot(result,symbol);ventureActions=result.researchActions||[];if(!cachedOnly)lastFetchBySymbol.set(fetchKey,Date.now());
   marketStatus.textContent='תמונת גרף מהשרת · '+symbol+' · '+interval+' · נר אחרון '+result.latestBarTime+' · '+(result.coverage||'');
   status.textContent=symbol.startsWith('TASE:')?'תל אביב · סוף יום · מחירים בשקלים (ILS). ניתוח AI של נתוני ישראל ממתין לאישור הספק.':result.scannerContext?'הגרף מסומן אוטומטית לפי נתוני הסריקה.':'נתוני Twelve Data נשארים בשרת. אפשר לבקש ניתוח וסימונים בצ׳אט.';
   if(!fromChat){if(!scannerContext)say('bot','נפתחה תמונת המחקר של '+symbol+'. ניתוח וסימונים מחושבים בשרת.');document.querySelector('[data-tab="charts"]').click();}
   return loaded;
  }
  let bars=result.bars.slice(-CHART_HISTORY_LIMIT),meta={source:crypto?'CoinLore':intrinio?'Intrinio':'Twelve Data',...(intrinio?{internalResearchOnly:true}:{} ),interval,receivedAt:result.receivedAt,...marketSnapshotMetadata(result),...(crypto?{internalResearchOnly:true,coverage:result.coverage||'CoinLore aggregated crypto data',quote:result.quote,latestBarMayBePartial:result.latestBarMayBePartial===true}:{})};
  const checked=prepareAnalysisCandles(bars,{...meta,minBars:21});bars=checked.bars;if(checked.quality)Object.assign(meta,{dataQuality:checked.quality,barPolicy:'previous-daily-sessions',latestBarMayBePartial:false});
  const context=datasetContext(symbol,bars,meta);
  chartRevision++;lastVisibleChart=null;loaded={symbol,bars,context,...meta};if(crypto)verifiedCrypto={data:loaded,id:authState.memberId};localChart.setData(symbol,bars);
  if(!crypto&&!memberMode)sessionStorage.setItem(privateAccessKey,passcode);
  try{if(intrinio)sessionStorage.removeItem(key);else sessionStorage.setItem(key,JSON.stringify({symbol,bars,...meta}))}catch{}
  lastFetchBySymbol.set(fetchKey,Date.now());renderStatus();datasetReady();
  marketStatus.textContent=crypto?'✓ CoinLore בלבד · ניסוי מחקר פנימי · '+symbol+' · '+interval+' · נר אחרון: '+result.latestBarTime+' · התקבלו: '+result.receivedAt+' · ציטוט נפרד: $'+result.quote.price+' (זמן עסקה אינו ידוע) · רענון REST לכל היותר פעם בדקה, ללא זרם עסקאות; הנר האחרון עשוי להיות חלקי.':
   '✓ נר אחרון: '+result.latestBarTime+' | '+(result.exchange||'בורסה לא ידועה')+' | אזור זמן: '+(result.exchangeTimezone||'לא ידוע')+' | מקור '+(intrinio?'Intrinio':'Twelve Data')+(result.cached?' (מטמון)':'')+' | '+(result.coverage||'כיסוי לא הוצהר')+(Number.isFinite(result.delayMinutes)?' | עיכוב מוצהר: '+result.delayMinutes+' דקות':intrinio?' | נתוני סוף יום, לא מחיר חי':'; נתונים עשויים להיות מעוכבים.');
  status.textContent='הגרף המקורי והצ׳אט מציגים כעת את אותם '+bars.length+' נרות. אפשר לבקש בצ׳אט ניתוח וסימונים.';
  if(!fromChat)say('bot',crypto?'נטענו '+bars.length+' נרות של '+symbol+' מ־CoinLore בלבד לניסוי מחקר פנימי. נר אחרון: '+result.latestBarTime+'. זהו צילום מצב REST ולא פיד עסקאות רציף; הנר האחרון עשוי להיות חלקי.':'📡 קיבלתי '+bars.length+' נרות של '+symbol+' בטווח '+interval+'. נר אחרון: '+result.latestBarTime+'.');
  if(!fromChat)document.querySelector('[data-tab="charts"]').click();
  return loaded;
 }catch(error){if(current()&&error.subscriptionRequired&&!fromChat)globalThis.location?.assign('/subscription.html');if(current()){marketStatus.textContent='לא התחבר: '+error.message;chartLoadState({phase:'error',error:error.message,hasChart:!!loaded&&loaded.symbol===symbol});}throw error;}
 finally{marketButton.disabled=false;if(current()&&loaded?.symbol===symbol)chartLoadState({phase:'ready',hasChart:true});}
}
marketButton.addEventListener("click",()=>loadMarketData().catch(error=>{marketStatus.textContent=error.message;chartLoadState({phase:'error',error:error.message,hasChart:!!loaded&&loaded.symbol===normSymbol()})}));
setInterval(()=>{if($('marketAutoRefresh')?.checked&&!document.hidden&&authState.authenticated&&!marketButton.disabled)marketButton.click()},61000);
window.addEventListener('asaf:logout',()=>{if($('marketAutoRefresh'))$('marketAutoRefresh').checked=false;lastFetchBySymbol.clear();if(['CoinLore','Intrinio','Twelve Data'].includes(loaded?.source)){chartRevision++;resetRequest();loaded=null;localChart.clear();try{sessionStorage.removeItem(key)}catch{}renderStatus();window.dispatchEvent(new Event('asaf:dataset-cleared'))}});
$("marketForgetCode").addEventListener("click",()=>{
 sessionStorage.removeItem(privateAccessKey);
 marketStatus.textContent="קוד הגישה הזמני נשכח מהמכשיר.";
});
const captureButton=$("captureChart"),preview=$("chartCapturePreview"),capturePanel=$("chartCapturePanel");
captureButton.addEventListener("click",()=>{
 try{
   const context=currentContext();
   if(!context)throw Error("נדרשים נתוני ספק שמתאימים לסימול הנוכחי");
   const image=localChart.snapshot();
   preview.src=image;
   capturePanel.hidden=false;
   document.querySelector('[data-tab="chat"]').click();
   ask("תנתח את התמונה ואת נתוני הגרף. זיהוי תבניות, פריצות, מחזורים, תמיכות וסיכונים — עם חוסר הוודאות והרמות המחושבות.",{image});
 }catch(error){marketStatus.textContent="אי אפשר לצלם ולנתח: "+error.message}
});
$("downloadChart").addEventListener("click",()=>{
 try{
   if(!currentContext())throw Error("אין נתוני גרף לסימול הנוכחי");
   const dataUrl=localChart.snapshot();
   const link=document.createElement("a");
   link.href=dataUrl;link.download="asaf-chart-"+normSymbol().replace(/[^A-Z0-9_-]/g,"_")+".png";
   link.click();
 }catch(error){marketStatus.textContent="הצילום נכשל: "+error.message}
});

form.addEventListener("submit",event=>{
 event.preventDefault();
 const q=message.value.trim();
 if(!q||chatBusy)return;
 message.value="";
 message.style.height="";
 ask(q);
});
$("chatClearData").addEventListener("click",()=>{
 chartRevision++;resetRequest();loaded=null;window.dispatchEvent(new Event("asaf:dataset-cleared"));
 localChart.clear();
 try{sessionStorage.removeItem(key)}catch{}
 renderStatus();
 status.textContent="נתוני הגרף הזמניים נמחקו מהמכשיר.";
});
document.querySelectorAll("[data-market-question]").forEach(button=>{
 button.addEventListener("click",()=>ask(button.getAttribute("data-market-question")));
});
const shortcut=$("chartChat");
if(shortcut)shortcut.addEventListener("click",()=>{
 document.querySelector('[data-tab="chat"]').click();
 ask("תנתח את הגרף הנוכחי והצג נקודת כניסה וסטופ־לוס עם התנאים לתרחיש");
});
// A newly selected interval must never reuse old candles, even for the same symbol.
$("marketInterval").addEventListener("change",()=>{
 chartRevision++;resetRequest();loaded=null;localChart.clear();
 try{sessionStorage.removeItem(key)}catch{}
 renderStatus();window.dispatchEvent(new Event("asaf:dataset-cleared"));
});
chartSymbol.addEventListener("input",event=>{
 // Programmatic setup/layout opens apply their own explicit interval.
 if(event?.isTrusted&&$('marketInterval').value!=='1day'){
  $('marketInterval').value='1day';$('marketInterval').dispatchEvent(new Event('change'));
 }
 loadMarketData.revision=(loadMarketData.revision||0)+1;chartRevision++;rememberSymbol();resetRequest();renderStatus();window.dispatchEvent(new Event("asaf:dataset-cleared"));if(loaded&&normSymbol()===loaded.symbol){if(loaded.presentation==='server-raster')localChart.setSnapshot({...loaded,symbol:loaded.symbol,latestBarTime:loaded.context.date});else localChart.setData(loaded.symbol,loaded.bars);datasetReady()}else localChart.clear()});
document.querySelector('[data-tab="charts"]').addEventListener("click",()=>requestAnimationFrame(()=>localChart.redraw()));
window.addEventListener('asaf:layout',()=>requestAnimationFrame(()=>localChart.redraw()));
restore();
say("bot","אני ASAF AI. כתוב למשל: פתח AAPL, הוסף ממוצע 20 וסמן תמיכות והתנגדויות; או: בדוק ספל וידית וראש וכתפיים הפוך. אבצע את כלי המחקר על נרות זמינים ואדווח מה בוצע ומה לא נמצא. פתיחת גרפים תלויה בחיבור ספק הנתונים; אין צורך להעלות קבצים.");
if(loaded&&normSymbol()===loaded.symbol)say("bot","נתוני "+loaded.symbol+" נטענו מחדש מהלשונית הנוכחית, עד "+loaded.context.date+".");
window.addEventListener('asaf:request-dataset',datasetReady);
queueMicrotask(datasetReady);
if(new URLSearchParams(location.search).get("tab")==="chat"){
 document.querySelector('[data-tab="chat"]').click();
}


message.addEventListener('keydown',event=>{if(shouldSendOnEnter(event,window.matchMedia('(pointer: coarse)').matches)){event.preventDefault();if(message.value.trim()&&!chatBusy)form.requestSubmit()}});
message.addEventListener('input',()=>{message.style.height='auto';message.style.height=Math.min(180,message.scrollHeight)+'px'});

// Preserve only the chart the user actually saw before opening full-page chat.
document.querySelector('[data-tab="chat"]').addEventListener('click',()=>{if(!loaded||loaded.symbol!==normSymbol()||!$('chatAutoChart').checked||$('localChartCanvas').getBoundingClientRect().width<1)return;try{lastVisibleChart={symbol:loaded.symbol,bars:loaded.bars,image:localChart.snapshot()}}catch{lastVisibleChart=null}},{capture:true});

window.addEventListener('asaf:ask-news',event=>{const id=event.detail?.id;if(typeof id!=='string'||id.length>1000)return;if(chatBusy){status.textContent='עצור או המתן לתשובה הקיימת לפני פתיחת שאלה על כותרת.';return}document.querySelector('[data-tab="chat"]').click();ask('הסבר בעברית את משמעות הכותרת המצורפת, מה עשוי להיות רלוונטי למשקיע ומה עדיין צריך לאמת. אל תטען שקראת את הכתבה המלאה.',{newsArticleId:id})});

// Invalidate pending tool plans if a user changes chart settings while AI waits.
document.querySelectorAll('#localChartPanel input,#localChartPanel select').forEach(control=>control.addEventListener('change',()=>{chartRevision++}));

let imageLanguageController;
function refreshRasterLanguage(){
 imageLanguageController?.abort();
 if(loaded?.presentation!=='server-raster'||!loaded.imageLanguage||loaded.symbol!==normSymbol()||loaded.interval!==$('marketInterval').value||loaded.imageLanguage===(document.documentElement.lang||'he'))return;
 imageLanguageController=new AbortController();
 const controller=imageLanguageController,timer=setTimeout(()=>controller.abort(),20000);
 void runVentureActions([],{signal:controller.signal,epoch:conversationEpoch,forceRender:true}).catch(error=>{if(error.name!=='AbortError')marketStatus.textContent=window.asafTranslate?.('נסה לטעון שוב')||'נסה לטעון שוב'}).finally(()=>clearTimeout(timer));
}
window.addEventListener('asaf:language',refreshRasterLanguage);
window.addEventListener('asaf:provider-image-ready',()=>queueMicrotask(refreshRasterLanguage));

const resumeSymbol=new URL(location.href).searchParams.get('symbol');
resumeWorkspaceChart({url:location.href,auth:authState,
 listen:fn=>window.addEventListener('asaf:auth',fn),unlisten:fn=>window.removeEventListener('asaf:auth',fn),
 replace:url=>history.replaceState(null,'',url),load:loadMarketData,
 isCurrent:()=>normSymbol()===resumeSymbol&&$('marketInterval').value==='1day',
 report:error=>{marketStatus.textContent=error.message}
});
