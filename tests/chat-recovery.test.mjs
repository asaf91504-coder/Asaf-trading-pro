import {eventStockMention} from '../chat-market-events.mjs';
import {subscriptionAccessError} from '../subscription-access.mjs';
import {createChatRequestTracker} from '../chat-request-client.mjs';
import {chatRequestCopy} from '../chat-request-copy.mjs';
import {questionAsset,questionAssetResolution,chatAssetClarification,chatAssetDataUnavailable,sameChatAsset,stockDiscoveryIntent} from '../chat-asset-intent.mjs';
import {resolveDiscoveryContext} from '../chat-discovery-context.mjs';
import {chatAnswerText} from '../chat-answer-presentation.mjs';
import {chatPresentationCopy} from '../chat-presentation-copy.mjs';
import {isLearningQuestion} from '../chat-request-intent.mjs';
import {issuerContext,publicMarketFreshIntent,publicMarketResearchEligible,publicMarketCorrectionIntent,publicResearchHistory} from '../chat-public-research-intent.mjs';
import {currentUSMarketIntent} from '../chat-market-intent.mjs';
import {chatThrottleCopy,chatThrottleDisplay} from '../chat-throttle-copy.mjs';
import {launchTranslations} from "../launch-translations.mjs";
import {languageCode,createTranslator} from '../interface-language.mjs';
import {entryStopText,compactEntryStopText,withoutScenarioText} from '../entry-stop-scenario.mjs';
import {localizedChatReply,renderChatReply} from '../chat-reply-ui.mjs';
import {journalIntent} from '../journal-chat-core.mjs';
import {renderSearchSources,labelChatSource} from '../web-search-ui.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {parseChartCommand,requestsChartControl} from '../chat-chart-actions.mjs';
import {isChatNearBottom} from '../chat-interaction.mjs';
import {recentAIBars} from '../chart-data.mjs';
import {requestsChartAnalysis,hasAnalysisCandles} from '../chart-analysis-request.mjs';
import {historyForModel,selectConversationMessages} from '../conversation-context.mjs';
const source=readFileSync(new URL('../stock-chat-ui.mjs',import.meta.url),'utf8');
const askSource=source.slice(source.indexOf('async function ask('),source.indexOf("$('clearConversation')"));
function setup({draft='',unavailable=false,cancelDuringAuth=false}={}){
 const nodes=new Map(),bubbles=[];let calls=0;const payloads=[];
 const element=()=>({value:'',textContent:'',disabled:false,style:{},children:[],append(v){this.children.push(v)},addEventListener(type,fn){this[type]=fn},dispatchEvent(){},focus(){this.focused=true}});
 const message=element();message.value=draft;const button=element();
 const ctx={subscriptionAccessError,chatHistory:{complete(){},newConversation(){return true}},log:{scrollTop:0,scrollHeight:0},chartRevision:0,requestsChartControl:()=>false,parseChartCommand:()=>({recognized:false,actions:[]}),message,chatBusy:false,conversationEpoch:0,conversation:[],pendingImage:null,requestController:null,authState:{enabled:true,authenticated:true,checkAvailable:!unavailable},form:{querySelector:()=>button},$:id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)},say:(role,content)=>{const el=element();el.textContent=content;bubbles.push(el);return el},document:{createElement:element},window:{confirm:()=>true},setTimeout,clearTimeout,AbortController,DOMException,Event,sessionStorage:{removeItem(){},getItem(){return ''}},freeAiAccessKey:'test',refreshAuth:async()=>{if(cancelDuringAuth)ctx.requestController.abort()},currentContext:()=>null,loaded:null,normSymbol:()=> 'AAPL',chartAttachment:()=>null,recentAIBars:()=>[],localChart:{},fetch:async(url,options)=>{calls++;payloads.push(JSON.parse(options.body));throw Error('network failed')},imageInput:null,imageStatus:null,setAiStatus(){}};
 ctx.chatRequests=createChatRequestTracker({storage:null});ctx.chatRequestCopy=chatRequestCopy;
 ctx.chatPresentationCopy=chatPresentationCopy;
 ctx.publicMarketCorrectionIntent=publicMarketCorrectionIntent;ctx.publicResearchHistory=publicResearchHistory;ctx.eventStockMention=eventStockMention;
 ctx.resolveDiscoveryContext=resolveDiscoveryContext;ctx.questionAsset=questionAsset;ctx.questionAssetResolution=questionAssetResolution;ctx.chatAssetClarification=chatAssetClarification;ctx.chatAssetDataUnavailable=chatAssetDataUnavailable;ctx.sameChatAsset=sameChatAsset;ctx.stockDiscoveryIntent=stockDiscoveryIntent;ctx.chatAnswerText=chatAnswerText;ctx.isLearningQuestion=isLearningQuestion;ctx.currentUSMarketIntent=currentUSMarketIntent;ctx.issuerContext=issuerContext;ctx.publicMarketFreshIntent=publicMarketFreshIntent;ctx.publicMarketResearchEligible=publicMarketResearchEligible;ctx.languageCode=languageCode;ctx.entryStopText=entryStopText;ctx.compactEntryStopText=compactEntryStopText;ctx.withoutScenarioText=withoutScenarioText;ctx.analysisReceipts=new Map();ctx.appendScenario=()=>{};ctx.chatThrottleDisplay=chatThrottleDisplay;ctx.localizedChatReply=localizedChatReply;ctx.renderChatReply=(el,parts)=>{ctx.lastReplyParts=parts;ctx.renderChatText(el,localizedChatReply(parts,ctx.window.asafTranslate))};
 ctx.journalIntent=journalIntent;ctx.mountJournalDraft=()=>{};ctx.isChatNearBottom=isChatNearBottom;ctx.recentAIBars=recentAIBars;
 ctx.requestsChartAnalysis=requestsChartAnalysis;ctx.hasAnalysisCandles=hasAnalysisCandles;
 ctx.renderSearchSources=renderSearchSources;ctx.historyForModel=historyForModel;ctx.selectConversationMessages=selectConversationMessages;ctx.renderChatText=(el,text)=>{el.textContent=text};
 ctx.chartSymbol=ctx.$('symbol');ctx.chartSymbol.value='AAPL';
 ctx.runChatActions=async actions=>{ctx.chartSymbol.value=actions[0].symbol;await ctx.loadMarketData();return {changed:true,messages:[]}};
 ctx.$('marketInterval').value='1day';ctx.window.dispatchEvent=()=>{};
 ctx.intrinioFeed=Promise.resolve({enabled:false,aiAnalysisEnabled:false});
 ctx.providerFeed={get:async()=>({intrinio:await ctx.intrinioFeed})};
 ctx.loadMarketData=async()=>{ctx.loaded=analysisData(ctx.normSymbol());ctx.currentContext=()=>ctx.loaded.context;return ctx.loaded};
 ctx.localChart.settings=()=>({style:'candles',indicators:[]});
 vm.createContext(ctx);vm.runInContext(askSource,ctx);return {ctx,message,bubbles,button,payloads,calls:()=>calls};
}

function analysisData(symbol='AAPL',source='Twelve Data'){
 const bars=Array.from({length:30},(_,i)=>({date:new Date(Date.UTC(2026,9,1+i)).toISOString().slice(0,10),open:100,high:102,low:99,close:101,volume:1000}));
 return {symbol,source,interval:'1day',bars,receivedAt:'2026-11-09T20:00:00Z',context:{date:bars.at(-1).date}};
}

test('a question sent during a language switch waits for the committed interface locale',async()=>{
 const s=setup();s.ctx.document.documentElement={lang:'en'};
 let commit;const pending=new Promise(resolve=>{commit=()=>{s.ctx.document.documentElement.lang='es';resolve()}});
 s.ctx.window.asafWaitForInterfaceLanguage=()=>pending;
 const asking=s.ctx.ask('What was the report? Answer in English.');
 assert.equal(s.calls(),0);commit();await asking;
 assert.equal(s.payloads[0].language,'es');
});

test('retry preserves the original request ID, data and response language',async()=>{
 const s=setup();s.ctx.document.documentElement={lang:'he'};
 await s.ctx.ask('Question in English',{newsArticleId:'chosen'});
 s.ctx.document.documentElement.lang='fr';
 await s.ctx.ask('Question in English',{retryPayload:s.payloads[0]});
 assert.deepEqual(s.payloads[1],s.payloads[0]);assert.ok(s.payloads[0].requestId);
});

test('local tool history retains Intrinio source after chart changes or data clearing',async()=>{
 const s=setup();s.ctx.parseChartCommand=parseChartCommand;s.ctx.loaded=analysisData('AAPL','Intrinio');
 s.ctx.runChatActions=async()=>({changed:true,messages:['סימון מקומי מהנתונים']});
 await s.ctx.ask('הוסף MA20');assert.equal(s.calls(),0);assert.ok(s.ctx.conversation.every(m=>m.chartContext.source==='Intrinio'));
 s.ctx.loaded=null;s.ctx.conversation.push({role:'user',content:'שאלה כללית על למידה',chartContext:{source:'none'}});
 await s.ctx.ask('שלום');assert.equal(s.calls(),1);assert.equal(s.payloads[0].history.length,1);assert.equal(s.payloads[0].history[0].content,'שאלה כללית על למידה');assert.equal(s.ctx.conversation.length,3);
});

test('display formatting does not overwrite the original conversational answer or its source',async()=>{
 const s=setup();s.ctx.loaded=analysisData();s.ctx.currentContext=()=>s.ctx.loaded.context;
 s.ctx.renderChatText=(el,text)=>{el.textContent=text.replaceAll('**','')};
 s.ctx.fetch=async()=>({ok:true,json:async()=>({answer:'זה **הסבר** עם הדגשה'})});
 await s.ctx.ask('הסבר');assert.equal(s.bubbles[1].textContent,'זה הסבר עם הדגשה');assert.equal(s.ctx.conversation.at(-1).content,'זה **הסבר** עם הדגשה');assert.equal(s.ctx.conversation.at(-1).chartContext.source,'Twelve Data');
});

test('analyze-chart button loads candles once and sends the exact displayed snapshot',async()=>{
 const s=setup();let loads=0,shown=0,payload;
 s.ctx.normSymbol=()=> 'NASDAQ:NVDA';
 s.ctx.window.dispatchEvent=event=>{if(event.type==='asaf:chart-actions')shown++};
 s.ctx.loadMarketData=async options=>{loads++;assert.equal(options.fromChat,true);assert.equal(options.isCurrent(),true);assert.equal(options.signal.aborted,false);s.ctx.loaded=analysisData('NASDAQ:NVDA');s.ctx.currentContext=()=>s.ctx.loaded.context;return s.ctx.loaded};
 s.ctx.fetch=async(_url,options)=>{payload=JSON.parse(options.body);return {ok:true,json:async()=>({answer:'ניתוח על הנתונים שנטענו'})}};
 await s.ctx.ask('נתח את הגרף');
 assert.equal(loads,1);assert.equal(shown,1);assert.equal(payload.symbol,'NASDAQ:NVDA');assert.equal(payload.source,'Twelve Data');assert.equal(payload.useServerMarket,true);assert.equal(payload.receivedAt,s.ctx.loaded.receivedAt);assert.deepEqual(payload.bars,s.ctx.loaded.bars);assert.match(s.bubbles[1].textContent,/30 נרות/);
});

test('matching candles are reused but wrong-symbol or wrong-interval data is loaded again',async()=>{
 for(const existing of [analysisData(),analysisData('NVDA'),{...analysisData(),interval:'1week'}]){
  const s=setup();let loads=0;const load=s.ctx.loadMarketData;s.ctx.loaded=existing;s.ctx.currentContext=()=>s.ctx.loaded.context;
  s.ctx.loadMarketData=async options=>{loads++;return load(options)};
  await s.ctx.ask('נתח את הגרף');
  assert.equal(loads,existing.symbol==='AAPL'&&existing.interval==='1day'?0:1);assert.equal(s.payloads[0].symbol,'AAPL');assert.equal(s.payloads[0].interval,'1day');
 }
});

test('blocked Intrinio analysis loads the chart, explains the restriction and never captures or sends it',async()=>{
 const s=setup();let loads=0,shown=0;
 s.ctx.loadMarketData=async()=>{loads++;s.ctx.loaded=analysisData('AAPL','Intrinio');s.ctx.currentContext=()=>s.ctx.loaded.context;return s.ctx.loaded};
 s.ctx.intrinioFeed=Promise.resolve({enabled:true,aiAnalysisEnabled:false});
 s.ctx.chartAttachment=()=>{throw Error('Restricted chart must not be captured')};
 s.ctx.window.dispatchEvent=()=>shown++;
 await s.ctx.ask('נתח את הגרף');
 assert.equal(loads,1);assert.equal(s.calls(),0);assert.match(s.bubbles[1].textContent,/ממתינים לאישור הספק/);assert.match(s.bubbles[1].textContent,/נתוני סוף יום/);assert.equal(s.ctx.conversation.length,0);assert.equal(s.ctx.chatBusy,false);assert.equal(shown,0);
 const open=s.bubbles[1].children[0];assert.equal(open.textContent,'הצג את הגרף שנטען');open.click();assert.equal(shown,1);
});

test('confirmed Intrinio configuration retains provenance and server-cache flags',async()=>{
 const s=setup();s.ctx.loaded=analysisData('AAPL','Intrinio');s.ctx.currentContext=()=>s.ctx.loaded.context;s.ctx.intrinioFeed=Promise.resolve({enabled:true,aiAnalysisEnabled:true});
 await s.ctx.ask('נתח את הגרף');assert.equal(s.calls(),1);assert.equal(s.payloads[0].source,'Intrinio');assert.equal(s.payloads[0].useServerIntrinio,true);assert.equal(s.payloads[0].useServerMarket,false);assert.equal(s.payloads[0].receivedAt,s.ctx.loaded.receivedAt);
});

test('provider failures stop analysis before the model and an explicit retry can load again',async()=>{
 const s=setup(),load=s.ctx.loadMarketData;let loads=0;
 s.ctx.loadMarketData=async()=>{loads++;throw Error('הספק אינו זמין')};
 await s.ctx.ask('נתח את הגרף');assert.equal(s.calls(),0);assert.equal(loads,1);assert.equal(s.message.value,'נתח את הגרף');assert.match(s.bubbles[1].textContent,/הספק אינו זמין/);
 s.ctx.loadMarketData=load;s.bubbles[1].children[2].click();await new Promise(resolve=>setImmediate(resolve));assert.equal(s.calls(),1);assert.equal(s.payloads[0].bars.length,30);
});

test('a failed symbol-command fetch is not silently repeated by analysis preparation',async()=>{
 const s=setup();s.ctx.parseChartCommand=parseChartCommand;
 s.ctx.runChatActions=async()=>({changed:false,dataLoadAttempted:true,messages:['טעינת הספק נכשלה']});
 s.ctx.loadMarketData=async()=>{throw Error('Duplicate provider request')};
 await s.ctx.ask('תנתח AAPL');assert.equal(s.calls(),0);assert.match(s.bubbles[1].textContent,/טעינת הנתונים לא הצליחה/);assert.doesNotMatch(s.bubbles[1].textContent,/Duplicate/);
});

test('chart analysis respects authentication and rejects stale or cancelled loading',async()=>{
 const anon=setup();anon.ctx.authState.authenticated=false;let loads=0;anon.ctx.loadMarketData=async()=>loads++;
 await anon.ctx.ask('נתח את הגרף');assert.equal(loads,0);assert.equal(anon.calls(),0);
 for(const stale of [true,false]){
  const s=setup();s.ctx.loadMarketData=async()=>{if(stale)s.ctx.conversationEpoch++;else s.ctx.requestController.abort()};
  await s.ctx.ask('נתח את הגרף');assert.equal(s.calls(),0);assert.equal(s.ctx.conversation.length,0);
 }
});

test('lessons, news questions and snapshot retries do not fetch candles automatically',async()=>{
 for(const [question,extra] of [['איך מנתחים גרף?',{}],['שלום',{}],['נתח את הגרף',{newsArticleId:'article'}],['נתח את הגרף',{retryPayload:{message:'נתח את הגרף',symbol:'AAPL',source:'Twelve Data',chartRevision:0}}]]){
  const s=setup();s.ctx.loadMarketData=async()=>{throw Error('Unexpected market request')};await s.ctx.ask(question,extra);assert.equal(s.calls(),1,question);
 }
});

test('a restricted saved retry is blocked even after clearing displayed data',async()=>{
 const s=setup();await s.ctx.ask('נתח את הגרף',{retryPayload:{source:'Intrinio',useServerIntrinio:true,symbol:'AAPL',bars:analysisData().bars}});
 assert.equal(s.calls(),0);assert.match(s.bubbles[1].textContent,/ממתינים לאישור הספק/);
});

function mountLifecycle(s){
 const c=s.ctx,events=new Map();
 Object.assign(c,{requestInvalidated:null,lastVisibleChart:null,key:'candles',chartSymbol:c.$('symbol'),rememberSymbol(){},renderStatus(){},datasetReady(){}});
 c.chartSymbol.value='AAPL';c.$('marketInterval').value='1day';c.normSymbol=()=>c.chartSymbol.value;
 c.$('chart').replaceChildren=()=>{};c.localChart.clear=()=>{};c.localChart.setData=()=>{};
 c.log.replaceChildren=()=>{s.bubbles.length=0};
 c.window.addEventListener=(name,fn)=>events.set(name,fn);c.window.dispatchEvent=()=>{};
 vm.runInContext(source.slice(source.indexOf('function resetRequest('),source.indexOf("$('cancelChat')?.addEventListener")),c);
 vm.runInContext(source.slice(source.indexOf("window.addEventListener('asaf:logout'"),source.indexOf('function setAiStatus(')),c);
 vm.runInContext(source.slice(source.indexOf("$('clearConversation')"),source.indexOf("$('exportConversation')")),c);
 vm.runInContext(source.slice(source.indexOf('// A newly selected interval'),source.indexOf("document.querySelector('[data-tab=\"charts\"]').addEventListener")),c);
 return events;
}
test('failed request restores draft without an automatic retry',async()=>{
 const s=setup();await s.ctx.ask('my question');assert.equal(s.message.value,'my question');assert.equal(s.calls(),1);assert.equal(s.button.disabled,false);assert.match(s.bubbles[1].children[0].textContent,/בבחירה הנוכחית/);
});
test('failure preserves a newer draft and offers explicit edit recovery',async()=>{
 const s=setup({draft:'new draft'});await s.ctx.ask('old question');assert.equal(s.message.value,'new draft');const edit=s.bubbles[1].children[1];edit.click();assert.equal(s.message.value,'old question');assert.equal(s.calls(),1);
});
test('cancellation during auth restores draft and completes pending bubble',async()=>{
 const s=setup({cancelDuringAuth:true});await s.ctx.ask('cancel me');assert.equal(s.message.value,'cancel me');assert.match(s.bubbles[1].textContent,/בוטלה/);assert.equal(s.calls(),0);assert.equal(s.ctx.chatBusy,false);
});
test('unavailable auth fails closed but retains prompt',async()=>{
 const s=setup({unavailable:true});await s.ctx.ask('keep me');assert.equal(s.calls(),0);assert.equal(s.message.value,'keep me');assert.match(s.bubbles[1].textContent,/לא ניתן לבדוק/);
});

test('missing login offers the actual account dialog without losing the question',async()=>{
 const s=setup();s.ctx.authState.authenticated=false;let opened=0;
 s.ctx.document.querySelector=selector=>{assert.equal(selector,'.terminal-account-button');return {click(){opened++}}};
 await s.ctx.ask('מהו ניתוח גרף?');assert.equal(s.calls(),0);assert.equal(s.message.value,'מהו ניתוח גרף?');
 assert.doesNotMatch(s.bubbles[1].textContent,/מעל הצ׳אט/);
 const login=s.bubbles[1].children.at(-1);assert.equal(login.textContent,'פתח התחברות');login.click();assert.equal(opened,1);assert.equal(s.message.value,'מהו ניתוח גרף?');assert.equal(s.calls(),0);
});

test('explicit retry preserves original request including symbol and headline',async()=>{
 const s=setup();await s.ctx.ask('headline question',{newsArticleId:'chosen'});assert.equal(s.calls(),1);s.ctx.normSymbol=()=> 'MSFT';const retry=s.bubbles[1].children[2];retry.click();await new Promise(resolve=>setImmediate(resolve));assert.equal(s.calls(),2);assert.deepEqual(s.payloads[1],s.payloads[0]);assert.equal(s.payloads[1].symbol,'AAPL');assert.equal(s.payloads[1].newsArticleId,'chosen');
});
test('explicit local chart control reports execution and does not spend an AI request',async()=>{
 const s=setup();s.ctx.parseChartCommand=parseChartCommand;let received;
 s.ctx.runChatActions=async actions=>{received=actions;return {changed:true,messages:['הופעל MA20.']}};
 await s.ctx.ask('הוסף ממוצע 20');assert.equal(s.calls(),0);assert.equal(received[0].indicator,'MA20');assert.match(s.bubbles[1].textContent,/הופעל MA20/);assert.equal(s.ctx.chatBusy,false);
});
test('earnings question with a source-memory constraint reaches public research unchanged without chart data',async()=>{
 const s=setup();Object.assign(s.ctx,{parseChartCommand,requestsChartControl,runChatActions:async()=>assert.fail('unexpected chart action')});
 const q='בדוק אם יש לך גישה למקור עדכני: מה הודיעה NVIDIA בדוח הרבעוני האחרון שלה? תן רק נתון אחד, תאריך וקישור רשמי מאומת; אם אינך יכול לאמת, אל תסתמך על זיכרון.';
 await s.ctx.ask(q);
 assert.equal(s.calls(),1);assert.equal(s.payloads[0].message,q);
 assert.equal(s.payloads[0].chartControl,undefined);assert.equal(s.payloads[0].chartToolReceipt,undefined);assert.equal(s.payloads[0].symbol,undefined);
 assert.doesNotMatch(s.bubbles[1].textContent,/הבקשה כוללת הוראה לא לבצע פעולה/);
});
test('stock selection with an analysis request continues to the model using resulting chart',async()=>{
 const s=setup();s.ctx.parseChartCommand=parseChartCommand;s.ctx.runChatActions=async()=>({changed:true,messages:['נבחרה AAPL.']});s.ctx.currentContext=()=>({date:'2026-10-28'});s.ctx.loaded={symbol:'AAPL',source:'Twelve Data',bars:[],interval:'1day'};s.ctx.localChart.settings=()=>({style:'candles',indicators:['MA20']});let payload;
 s.ctx.fetch=async(_,options)=>{payload=JSON.parse(options.body);return {ok:true,json:async()=>({answer:'ניתוח אמיתי מהמודל'})}};
 await s.ctx.ask('תנתח AAPL');assert.equal(payload.symbol,'AAPL');assert.equal(payload.chartControl,false);assert.match(s.bubbles[1].textContent,/נבחרה AAPL/);assert.match(s.bubbles[1].textContent,/ניתוח אמיתי/);
});
test('same-symbol dataset replacement prevents stale model actions from executing',async()=>{
 const s=setup();let executions=0;s.ctx.runChatActions=async()=>{executions++;return {messages:['changed']}};
 s.ctx.fetch=async()=>{s.ctx.chartRevision++;return {ok:true,json:async()=>({answer:'תכנון',actions:[{type:'indicator',indicator:'MA20',enabled:true}]})}};
 await s.ctx.ask('question');assert.equal(executions,0);assert.match(s.bubbles[1].textContent,/נתוני הגרף השתנו/);
});
test('local display commands work without sign-in but model requests remain protected',async()=>{
 const local=setup();local.ctx.authState.authenticated=false;local.ctx.parseChartCommand=parseChartCommand;local.ctx.runChatActions=async()=>({changed:true,messages:['הופעל MA20.']});await local.ctx.ask('הוסף MA20');assert.match(local.bubbles[1].textContent,/הופעל MA20/);assert.equal(local.calls(),0);
 const remote=setup();remote.ctx.authState.authenticated=false;await remote.ctx.ask('explain market');assert.equal(remote.calls(),0);assert.match(remote.bubbles[1].textContent,/להיכנס לחשבון/);
});

test('a late text analysis warns when the selected chart changes, even without tool actions',async()=>{
 const s=setup();s.ctx.fetch=async()=>{s.ctx.chartRevision++;return {ok:true,json:async()=>({answer:'analysis of original snapshot'})}};
 await s.ctx.ask('explain this chart');assert.match(s.bubbles[1].textContent,/הגרף השתנה/);assert.match(s.bubbles[1].textContent,/analysis of original snapshot/);
});

test('numeric chart analysis avoids an unnecessary vision request while an explicit screenshot is retained',async()=>{
 const s=setup();let options;
 s.ctx.chartAttachment=o=>{options=o;return null};s.ctx.$('chatAutoChart').checked=true;
 await s.ctx.ask('מה המגמה לפי הגרף?');assert.equal(options.auto,false);
 const visual=setup();visual.ctx.chartAttachment=o=>{options=o;return null};visual.ctx.$('chatAutoChart').checked=true;
 await visual.ctx.ask('מה רואים בתמונה?',{image:'data:image/png;base64,dGVzdA=='});assert.equal(options.auto,true);assert.equal(options.manual,'data:image/png;base64,dGVzdA==');
});

test('retry after unavailable auth rechecks login and keeps headline and a newer draft',async()=>{
 const s=setup({unavailable:true,draft:'new draft'});
 await s.ctx.ask('original question',{newsArticleId:'chosen'});
 assert.equal(s.calls(),0);
 const retry=s.bubbles[1].children[2];
 assert.match(retry.textContent,/בבחירה הנוכחית/);
 s.ctx.refreshAuth=async()=>{s.ctx.authState.checkAvailable=true};
 retry.click();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(s.calls(),1);
 assert.equal(s.payloads[0].message,'original question');
 assert.equal(s.payloads[0].newsArticleId,'chosen');
 assert.equal(s.message.value,'new draft');
});

test('retry while auth is still unavailable never sends an AI request',async()=>{
 const s=setup({unavailable:true});await s.ctx.ask('keep me');
 s.bubbles[1].children[2].click();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(s.calls(),0);assert.equal(s.message.value,'keep me');
 assert.equal(s.ctx.chatBusy,false);
});

test('answer completion keeps the reading position unless already following the bottom',async()=>{
 for(const [top,expected] of [[100,100],[1050,1500]]){
  const s=setup();Object.assign(s.ctx.log,{scrollTop:top,scrollHeight:1500,clientHeight:400});
  s.ctx.fetch=async()=>({ok:true,json:async()=>({answer:'A completed analysis'})});
  await s.ctx.ask('explain');assert.equal(s.ctx.log.scrollTop,expected);
 }
});

test('slow preparation does not consume model budget and completed requests clear all timers',async()=>{
 const s=setup(),timers=new Map();let id=0,preparationTimer;
 s.ctx.setTimeout=(fn,ms)=>{timers.set(++id,{fn,ms});return id};
 s.ctx.clearTimeout=id=>timers.delete(id);
 s.ctx.refreshAuth=async()=>{preparationTimer=[...timers.keys()][0];assert.equal(timers.get(preparationTimer).ms,30000)};
 s.ctx.fetch=async()=>{
  assert.equal(timers.has(preparationTimer),false);
  assert.ok([...timers.values()].some(t=>t.ms===65000));
  [...timers.values()].find(t=>t.ms===20000).fn();
  assert.match(s.ctx.$('chatRequestState').textContent,/עדיין מעבד/);
  return {ok:true,json:async()=>({answer:'completed after a slow preparation'})};
 };
 await s.ctx.ask('analysis');assert.match(s.bubbles[1].textContent,/completed after/);assert.equal(timers.size,0);
});

test('explanatory chart command sends the execution receipt to the model and retains chart scope',async()=>{
 const s=setup();s.ctx.parseChartCommand=()=>({recognized:true,actions:[{type:'indicator',indicator:'MA20',enabled:true}],message:''});
 s.ctx.runChatActions=async()=>({changed:true,messages:['הופעל MA20.']});
 s.ctx.currentContext=()=>({});s.ctx.loaded={symbol:'AAPL',source:'CSV',interval:'1day',receivedAt:'2026-11-06T00:00:00Z',bars:[]};s.ctx.localChart.settings=()=>({});
 let payload;s.ctx.fetch=async(_url,options)=>{payload=JSON.parse(options.body);return {ok:true,json:async()=>({answer:'הממוצע מסייע להשוות את המחיר למגמה האחרונה.'})}};
 await s.ctx.ask('הוסף MA20 ולמה הוא חשוב?');assert.match(payload.chartToolReceipt,/הופעל MA20/);assert.equal(s.ctx.conversation.at(-1).chartContext.symbol,'AAPL');assert.equal(s.ctx.conversation.at(-1).chartContext.interval,'1day');assert.match(s.bubbles[1].textContent,/מסייע/);
});

test('switching stocks and intervals preserves conversation history with each turn scoped to its chart',async()=>{
 const s=setup();mountLifecycle(s);const sent=[];
 s.ctx.fetch=async(_url,options)=>{sent.push(JSON.parse(options.body));return {ok:true,json:async()=>({answer:'A conceptual reply, no market prices'})}};
 await s.ctx.ask('הסבר איך בוחנים סיכון');
 s.ctx.chartSymbol.value='NVDA';s.ctx.chartSymbol.input();
 s.ctx.$('marketInterval').value='1week';s.ctx.$('marketInterval').change();
 await s.ctx.ask('ואיך זה קשור למניה הזו?');
 const current=sent[1];assert.equal(current.symbol,'NVDA');assert.equal(current.interval,'1week');
 assert.equal(current.history.length,2);assert.equal(current.history[0].chartContext.symbol,'AAPL');assert.equal(current.history[0].chartContext.interval,'1day');
 assert.equal(current.bars,null);assert.equal(current.useServerMarket,false);assert.equal(s.ctx.conversation.at(-1).chartContext.symbol,'NVDA');
});

test('chart changes end pending bubbles, preserve history and recover only an empty draft',async()=>{
 for(const draft of ['', 'a newer draft']){
  const s=setup({draft});mountLifecycle(s);let finish,signal,entered;
  s.ctx.conversation=[{role:'user',content:'earlier context',chartContext:{symbol:'AAPL'}}];
  const ready=new Promise(resolve=>entered=resolve);
  s.ctx.fetch=async(_url,options)=>{signal=options.signal;entered();return new Promise(resolve=>finish=resolve)};
  const pending=s.ctx.ask('explain the old chart');await ready;
  s.ctx.chartSymbol.value='NVDA';s.ctx.chartSymbol.input();
  assert.equal(signal.aborted,true);assert.equal(s.ctx.chatBusy,false);assert.match(s.bubbles[1].textContent,/בדיקת מצב|הבקשה נעצרה/);
  assert.equal(s.message.value,draft||'explain the old chart');assert.equal(s.ctx.conversation.length,1);
  finish({ok:true,json:async()=>({answer:'late answer that must be discarded'})});await pending;
  assert.equal(s.ctx.conversation.length,1);assert.doesNotMatch(s.bubbles[1].textContent,/late answer/);
 }
});

test('new conversation and logout clear retained history without restoring an abandoned question',async()=>{
 for(const action of ['new','logout']){
  const s=setup();const events=mountLifecycle(s);let finish,entered;
  s.ctx.conversation=[{role:'user',content:'private old conversation'}];
  const ready=new Promise(resolve=>entered=resolve);
  s.ctx.fetch=async()=>{entered();return new Promise(resolve=>finish=resolve)};
  const pending=s.ctx.ask('abandoned question');await ready;
  if(action==='new')s.ctx.$('clearConversation').click();else events.get('asaf:logout')();
  assert.equal(s.ctx.conversation.length,0);assert.equal(s.message.value,'');assert.equal(s.ctx.requestInvalidated,null);
  finish({ok:true,json:async()=>({answer:'old private answer'})});await pending;
  assert.equal(s.ctx.conversation.length,0);assert.ok(s.bubbles.every(b=>!b.textContent.includes('old private answer')));
 }
});

test('explanations reach the model without candles and include an honest local tool receipt',async()=>{
 const s=setup();s.ctx.parseChartCommand=parseChartCommand;s.ctx.$('marketInterval').value='1week';
 s.ctx.runChatActions=async()=>({changed:true,messages:['הופעל MA20; אין נרות לניתוח מספרי.']});
 let sent;s.ctx.fetch=async(_url,options)=>{sent=JSON.parse(options.body);return {ok:true,json:async()=>({answer:'MA20 הוא ממוצע של עשרים נרות; אין כאן נתוני מחיר.'})}};
 await s.ctx.ask('הוסף MA20 ותסביר למה הוא חשוב');
 assert.ok(sent);assert.equal(sent.bars,null);assert.equal(sent.source,'none');assert.equal(sent.interval,'1week');
 assert.equal(sent.useServerMarket,false);assert.equal(sent.chartControl,false);assert.match(sent.chartToolReceipt,/אין נרות/);
 assert.match(s.bubbles[1].textContent,/עשרים נרות/);
});

test('an unavailable chart command can be explained but still cannot bypass model authentication',async()=>{
 const s=setup();s.ctx.parseChartCommand=()=>({recognized:true,actions:[],message:'טווח לא נתמך'});
 let sent;s.ctx.fetch=async(_url,options)=>{sent=JSON.parse(options.body);return {ok:true,json:async()=>({answer:'הסבר למגבלה'})}};
 await s.ctx.ask('למה הבקשה הזו לא נתמכת?');assert.equal(sent.chartToolReceipt,'');assert.match(s.bubbles[1].textContent,/הסבר למגבלה/);
 const anonymous=setup();anonymous.ctx.authState.authenticated=false;anonymous.ctx.parseChartCommand=parseChartCommand;
 anonymous.ctx.runChatActions=async()=>({messages:['הופעל MA20.']});await anonymous.ctx.ask('הוסף MA20 ותסביר למה');
 assert.equal(anonymous.calls(),0);assert.match(anonymous.bubbles[1].textContent,/להיכנס לחשבון/);
});

test('gateway HTML errors preserve the question and snapshot without falsely requiring a redeploy',async()=>{
 for(const status of [502,503,504]){
  const s=setup();let calls=0;
  s.ctx.fetch=async()=>{calls++;return {ok:false,status,json:async()=>{throw new SyntaxError('Unexpected token <')}}};
  await s.ctx.ask('בדוק את הגרף שנבחר',{newsArticleId:'retained-headline'});
  assert.equal(calls,1);assert.equal(s.message.value,'בדוק את הגרף שנבחר');assert.equal(s.button.disabled,false);
  assert.doesNotMatch(s.bubbles[1].textContent,/לא נפרסה|GitHub/);
  assert.match(s.bubbles[1].textContent,new RegExp('HTTP '+status));
  assert.equal(s.bubbles[1].children[2].textContent,'נסה שוב עם אותם נתונים');
 }
});

test('invalid successful JSON and cancellation during response parsing retain distinct recovery messages',async()=>{
 for(const cancelled of [false,true]){
  const s=setup();s.ctx.fetch=async()=>({ok:true,status:200,json:async()=>{if(cancelled)throw new DOMException('Cancelled','AbortError');throw new SyntaxError('bad JSON')}});
  await s.ctx.ask('שאלה שמורה');assert.equal(s.message.value,'שאלה שמורה');assert.equal(s.ctx.chatBusy,false);
  assert.match(s.bubbles[1].textContent,cancelled?/הבקשה בוטלה/:/תשובה לא תקינה/);
  assert.doesNotMatch(s.bubbles[1].textContent,/לא נפרסה|GitHub/);
 }
});

test('journal drafting never calls the market provider or LLM and does not claim it saved',async()=>{
 const s=setup();let drafts=0;
 s.ctx.mountJournalDraft=()=>{drafts++};
 s.ctx.loadMarketData=async()=>{throw Error('No market data needed for journaling')};
 await s.ctx.ask('תרשום ביומן NVDA כניסה 100 כמות 10');
 assert.equal(drafts,1);assert.equal(s.calls(),0);assert.equal(s.ctx.chatBusy,false);
 assert.match(s.ctx.conversation.at(-1).content,/רק בכפתור/);
});

test('old scanner raw-data events cannot reopen a provider canvas',()=>{
 const s=setup(),events=mountLifecycle(s),c=s.ctx,originalDollar=c.$;
 c.$=id=>id==='chart'?null:originalDollar(id);
 c.status=c.$('chatStatus');c.CHART_HISTORY_LIMIT=2000;c.cryptoIntervals=new Set();c.marketSnapshotMetadata=()=>({});c.datasetContext=(symbol,bars,meta)=>({symbol,bars,...meta});
 c.sessionStorage.setItem=()=>{};let rendered;c.localChart.setData=(symbol,bars)=>{rendered={symbol,bars}};
 vm.runInContext(source.slice(source.indexOf("window.addEventListener('asaf:load-dataset'"),source.indexOf('$("forgetFreeAiCode")')),c);
 const data=analysisData('NVDA');events.get('asaf:load-dataset')({detail:data});
 assert.equal(rendered,undefined);assert.equal(c.loaded,null);
 c.chartSymbol.value='MSFT';c.chartSymbol.input();assert.equal(c.chartSymbol.value,'MSFT');
});

const replyLocales=['he','en','es','ar','fr','de','pt','ru','zh','ja'];
const reviewModel='Keep model prose untouched: טקסט מקורי, NASDAQ:NVDA and 102.75.';
function setupLocalizedReply(locale){
 const s=setup();
 s.ctx.document.documentElement={lang:locale};
 const raw=locale==='he'?{}:JSON.parse(readFileSync(new URL('../locales/'+locale+'.json',import.meta.url),'utf8'));
 s.ctx.window.asafTranslate=createTranslator({...raw,...launchTranslations[locale]});
 return s;
}
for(const locale of replyLocales){
 function checkedCopy(rendered,canonical,translate){
  const copy=translate(canonical);
  assert.ok(rendered.includes(copy),copy);
  if(locale!=='he'){assert.notEqual(copy,canonical);assert.doesNotMatch(copy,/[\u0590-\u05ff]/u)}
 }
 test(`client chat ${locale}: an active-chart change localizes both warnings without running stale actions`,async()=>{
  const s=setupLocalizedReply(locale);let executions=0;
  s.ctx.runChatActions=async()=>{executions++};
  s.ctx.fetch=async()=>{s.ctx.chartRevision++;return {ok:true,json:async()=>({answer:reviewModel,actions:[{type:'indicator',indicator:'MA20',enabled:true}]})}};
  await s.ctx.ask('Review this snapshot');
  const rendered=s.bubbles[1].textContent, saved=s.ctx.conversation.at(-1).content;
  assert.equal(executions,0);assert.equal(rendered,saved);assert.ok(rendered.startsWith(reviewModel));
  for(const text of ['שים לב: זו תשובה על צילום הנתונים שנשלח. הגרף השתנה בזמן ההמתנה; הניתוח אינו מתייחס לתצוגה החדשה.','לא בוצעו כלים: המניה או נתוני הגרף השתנו מאז שליחת הבקשה. שלח בקשה חדשה על הגרף הנוכחי.'])checkedCopy(rendered,text,s.ctx.window.asafTranslate);
 });
 test(`client chat ${locale}: history restriction and validated execution receipt preserve OpenAI and MA20`,async()=>{
  const s=setupLocalizedReply(locale);
  s.ctx.runChatActions=async()=>({messages:['הופעל MA20.']});
  s.ctx.fetch=async()=>({ok:true,json:async()=>({answer:reviewModel,historyRestricted:true,actions:[{type:'indicator',indicator:'MA20',enabled:true}]})});
  await s.ctx.ask('Propose a chart action');
  const rendered=s.bubbles[1].textContent;
  assert.ok(s.ctx.conversation.at(-1).content.startsWith(reviewModel));assert.match(rendered,/OpenAI/);assert.match(rendered,/MA20/);
  assert.equal(s.ctx.lastReplyParts.before,'הופעל MA20.');assert.equal(s.ctx.conversation.at(-1).toolReceipt,'הופעל MA20.');assert.doesNotMatch(s.ctx.conversation.at(-1).content,/MA20/);
  for(const text of ['השיחה הקודמת לא צורפה לתשובה זו כי היא כוללת נתוני ספק שטרם אושרו לשימוש ב-OpenAI. אפשר לפתוח שיחה חדשה.','הופעל MA20.'])checkedCopy(rendered,text,s.ctx.window.asafTranslate);
 });
 test(`client chat ${locale}: a chart execution error gets a localized message and no raw internal error`,async()=>{
  const s=setupLocalizedReply(locale);
  s.ctx.runChatActions=async()=>{throw Error('INTERNAL ERROR שגיאת מערכת')};
  s.ctx.fetch=async()=>({ok:true,json:async()=>({answer:reviewModel,actions:[{type:'indicator',indicator:'MA20',enabled:true}]})});
  await s.ctx.ask('Propose a chart action');
  const rendered=s.bubbles[1].textContent;
  assert.equal(rendered,s.ctx.conversation.at(-1).content);assert.ok(rendered.startsWith(reviewModel));
  assert.doesNotMatch(rendered,/INTERNAL ERROR|שגיאת מערכת/);
  checkedCopy(rendered,'לא ניתן לבצע את פעולות הגרף. נסה שוב.',s.ctx.window.asafTranslate);
 });
 test(`client chat ${locale}: search metadata stays out of the visible and saved answer`,async()=>{
  const s=setupLocalizedReply(locale);
  const source={id:1,title:'INTERNAL_SOURCE_TITLE',url:'https://example.test/market'};
  s.ctx.fetch=async()=>({ok:true,json:async()=>({answer:reviewModel+' [1]',webSearch:{status:'available',sources:[source]},newsArticle:{url:'https://example.test/news',source:'Reuters'}})});
  await s.ctx.ask('Can you check market research?');
  assert.equal(s.bubbles[1].textContent,reviewModel);
  assert.equal(s.ctx.conversation.at(-1).content,reviewModel);
  assert.equal(s.bubbles[1].children.length,0);
 });
}

test('the owner success response is accepted on the first request without a credit quote or plan dialog',async()=>{
 const s=setup();let confirms=0,requests=0,plans=0,status;
 s.ctx.window.confirm=()=>{confirms++;return false};s.ctx.showCreditPlans=()=>{plans++};
 s.ctx.setAiStatus=text=>{status=text};s.ctx.fetch=async(_url,opts)=>{
  requests++;const payload=JSON.parse(opts.body);assert.equal(payload.creditConsent,undefined);
  return {status:200,ok:true,json:async()=>({answer:'Answer on the first request.',provider:'openai',model:'fixture',ownerChatNoAppCredits:true})};
 };
 await s.ctx.ask('Explain an indicator');
 assert.equal(requests,1);assert.equal(confirms,0);assert.equal(plans,0);
 assert.match(s.bubbles[1].textContent,/Answer on the first request/);assert.match(status,/ללא ניכוי קרדיטים באתר/);
});

const rateLimitResponses=[
 ['known owner request burst',()=>Response.json({code:'owner_chat_burst_limited',error:'LEGACY שגיאה'},{status:429}),'owner_chat_burst_limited'],
 ['known owner burst service failure',()=>Response.json({code:'owner_chat_burst_unavailable',error:'LEGACY שגיאה'},{status:503}),'owner_chat_burst_unavailable'],
 ['known shared throttle',()=>Response.json({code:'chat_shared_quota_exhausted',error:'LEGACY שגיאה'}, {status:429}),'chat_shared_quota_exhausted'],
 ['missing body fields',()=>Response.json(null,{status:429}),'chat_throttle_unknown'],
 ['non-JSON gateway body',()=>new Response('<html>GATEWAY שגיאה</html>',{status:429}),'chat_throttle_unknown'],
 ['unexpected code and untranslated body',()=>Response.json({code:'not_known',error:'LEGACY שגיאה'},{status:429}),'chat_throttle_unknown'],
 ['known quota service failure',()=>Response.json({code:'chat_quota_unavailable',error:'LEGACY שגיאה'},{status:503}),'chat_quota_unavailable'],
];
for(const locale of replyLocales)for(const [name,response,code] of rateLimitResponses)test(`client chat ${locale}: ${name} keeps the draft and matches the requested locale`,async()=>{
 const s=setupLocalizedReply(locale);let attempts=0;
 s.ctx.fetch=async()=>{attempts++;return response()};
 const question='Please explain volatility';await s.ctx.ask(question);
 assert.equal(attempts,1);assert.equal(s.message.value,question);assert.equal(s.ctx.conversation.length,0);
 const actual=s.bubbles[1].textContent;assert.equal(actual,'⚠️ '+chatThrottleCopy(code,locale));
 assert.doesNotMatch(actual,/LEGACY|GATEWAY/);if(locale!=='he')assert.doesNotMatch(actual,/[\u0590-\u05ff]/u);
});

for(const question of ['מה אתה חושב על השוק היום','מה אתה חושב על השוק'])test('broad market request isolates the selected chart: '+question,async()=>{
 const s=setup({draft:question});
 s.ctx.loaded={symbol:'AAPL',source:'Intrinio',bars:[{close:123.45}],context:{close:123.45}};
 s.ctx.currentContext=()=>s.ctx.loaded.context;
 s.ctx.providerFeed={get:async()=>{throw Error('market overview must not read the selected chart provider')}};
 s.ctx.fetch=async(url,options)=>{
  const {requestId,...payload}=JSON.parse(options.body);assert.ok(requestId);assert.deepEqual(payload,{message:question,language:'he',webSearch:false});
  return {ok:true,json:async()=>({answer:'סקירת שוק כללית',responseLanguage:'he'})};
 };
 await s.ctx.ask(question);
 assert.match(s.bubbles.at(-1).textContent,/סקירת שוק כללית/);
 assert.doesNotMatch(s.bubbles.at(-1).textContent,/תשתנה|השתנה|Intrinio|AAPL/);
});

test('public factual corrections isolate the original public question from a blocked unrelated chart',async()=>{
 for(const [question,prior] of [
  ['זה לא נכון, תבדוק שוב','מה הודיעה NVIDIA בדוח הרבעוני האחרון שלה?'],
  ["that's incorrect, verify",'What did NVIDIA announce in its latest earnings report?']
 ]){
  const s=setup();s.ctx.authState.memberId='correction-member';s.ctx.loaded=analysisData('AAPL','Intrinio');
  s.ctx.conversation=[
   {role:'user',content:'My portfolio password is private-account-text'},
   {role:'assistant',content:'Earlier private assistant text with account 123456789'},
   {role:'user',content:prior,chartContext:{symbol:'UNRELATED',source:'Intrinio'}},
   {role:'assistant',content:'Possibly incorrect response; private assistant detail'},
  ];
  s.ctx.currentContext=()=>assert.fail('public corrections must not read the unrelated chart');
  s.ctx.loadMarketData=()=>assert.fail('public corrections must not load candles');
  s.ctx.providerFeed.get=()=>assert.fail('public corrections must not consult chart licence gates');
  s.ctx.chartAttachment=()=>assert.fail('public corrections must not capture charts');
  s.ctx.runChatActions=()=>assert.fail('public corrections must not execute chart actions');
  let payload;s.ctx.fetch=async(_url,options)=>{payload=JSON.parse(options.body);return Response.json({answer:'Verified public answer',source:'public-web'})};
  await s.ctx.ask(question);
  assert.equal(payload.message,question);assert.deepEqual(payload.history,[{role:'user',content:prior}]);
  assert.doesNotMatch(JSON.stringify(payload),/private|UNRELATED|Intrinio|bars|chartSettings|chartToolReceipt|receivedAt/);
  assert.equal(payload.image,undefined);assert.equal(payload.symbol,undefined);assert.equal(payload.webSearch,false);
  assert.equal(s.bubbles[0].textContent,question);assert.equal(s.ctx.conversation.at(-2).content,question);
  assert.equal(s.ctx.lastReplyParts.before,'');assert.equal(s.ctx.lastReplyParts.after,'');
 }
});

test('public bond questions skip an unrelated restricted chart and remain eligible for automatic research',async()=>{
 const s=setup();s.ctx.loaded=analysisData('SPY','Intrinio');
 s.ctx.currentContext=()=>assert.fail('public bond questions must not read the selected chart');
 s.ctx.loadMarketData=()=>assert.fail('public bond questions must not load candles');
 s.ctx.providerFeed.get=()=>assert.fail('public bond questions must not consult chart licence gates');
 s.ctx.chartAttachment=()=>assert.fail('public bond questions must not capture chart images');
 s.ctx.runChatActions=()=>assert.fail('public bond questions must not run chart commands');
 const question='How do make-whole callable bonds work?';
 assert.equal(publicMarketResearchEligible(question),true);
 let payload;s.ctx.fetch=async(_url,options)=>{payload=JSON.parse(options.body);return Response.json({answer:'A make-whole call compensates bondholders according to the bond terms.'})};
 await s.ctx.ask(question);
 assert.equal(payload.message,question);assert.equal(payload.source,'none');assert.equal(payload.symbol,'');
 assert.equal(payload.bars,null);assert.equal(payload.image,null);assert.equal(payload.chartSettings,null);
 assert.equal(payload.chartToolReceipt,'');assert.equal(payload.chartControl,false);
 assert.equal(payload.useServerMarket,false);assert.equal(payload.useServerIntrinio,false);assert.equal(payload.useServerCrypto,false);
 assert.equal(s.ctx.lastReplyParts.before,'');assert.equal(s.ctx.lastReplyParts.after,'');
});

test('a plain stock opinion still loads the named ticker and uses its verified chart data',async()=>{
 for(const question of ['מה דעתך על NVDA?','What do you think about NVDA?']){
  const s=setup();s.ctx.chartSymbol.value='SPY';s.ctx.normSymbol=()=>s.ctx.chartSymbol.value;
  s.ctx.loaded=analysisData('SPY');s.ctx.currentContext=()=>s.ctx.loaded.context;
  s.ctx.document.querySelector=()=>({click(){}});
  let selected;
  s.ctx.runChatActions=async actions=>{selected=actions[0].symbol;s.ctx.chartSymbol.value=selected;s.ctx.loaded=analysisData(selected);return {changed:true,messages:[]}};
  let payload;s.ctx.fetch=async(_url,options)=>{payload=JSON.parse(options.body);return Response.json({answer:'The opinion uses the selected stock’s verified data.'})};
  await s.ctx.ask(question);
  assert.ok(selected?.endsWith('NVDA'));assert.equal(payload.symbol,selected);assert.equal(payload.source,'Twelve Data');
  assert.equal(payload.useServerMarket,true);assert.equal(payload.bars.length,30);
 }
});

test('a public correction keeps its original tracker key and exact payload through status checking and resend',async()=>{
 const s=setup();s.ctx.authState.memberId='correction-member';
 const question="that's incorrect, verify",prior='What is an ETF?';
 s.ctx.conversation=[{role:'user',content:prior},{role:'assistant',content:'Unverified answer'}];
 const posts=[];let gets=0;
 s.ctx.loadMarketData=()=>assert.fail('public correction recovery cannot load candles');
 s.ctx.fetch=async(_url,options)=>{
  if(options.method==='POST'){
   posts.push(JSON.parse(options.body));
   if(posts.length===1)throw Error('response lost');
   return Response.json({answer:'Verified answer',request:{state:'completed'}});
  }
  gets++;return Response.json({code:'chat_request_not_found',request:{state:'not_found'}},{status:404});
 };
 await s.ctx.ask(question);
 const pending=s.ctx.chatRequests.find('correction-member',question);
 assert.ok(pending);assert.equal(s.ctx.chatRequests.find('correction-member',prior),undefined);
 await s.ctx.ask(question);assert.equal(posts.length,1);assert.equal(gets,1);
 s.bubbles.at(-1).children[2].click();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(posts.length,2);assert.deepEqual(posts[1],posts[0]);assert.equal(posts[1].requestId,pending.id);
 assert.equal(posts[1].message,question);assert.deepEqual(posts[1].history,[{role:'user',content:prior}]);
 assert.equal(s.ctx.chatRequests.find('correction-member',question),undefined);
});

test('a correction after a chart or private question does not turn an older public question into web research',async()=>{
 for(const latest of ['נתח את הגרף והצג נקודת כניסה וסטופ','What is the value of my portfolio?']){
  const s=setup();s.ctx.loaded=analysisData('AAPL','Intrinio');s.ctx.currentContext=()=>s.ctx.loaded.context;
  s.ctx.conversation=[{role:'user',content:'What is an ETF?'},{role:'assistant',content:'Public explanation'},{role:'user',content:latest},{role:'assistant',content:'An answer'}];
  await s.ctx.ask("that's incorrect, verify");
  assert.equal(s.calls(),0);assert.match(s.bubbles.at(-1).textContent,/ממתינים לאישור הספק/);
 }
});

test('CRWV trade review selects and annotates its data before the model request',async()=>{
 const s=setup();s.ctx.parseChartCommand=parseChartCommand;s.ctx.requestsChartControl=requestsChartControl;let symbol='AAPL',actions;
 s.ctx.normSymbol=()=>symbol;
 s.ctx.runChatActions=async input=>{actions=input;symbol=input.find(a=>a.type==='symbol').symbol;s.ctx.loaded=analysisData(symbol);s.ctx.currentContext=()=>s.ctx.loaded.context;return {changed:true,dataLoadAttempted:true,messages:['גרף מוכן']}};
 await s.ctx.ask('תנתח לי את CRWV ותגיד מתי להיכנס ולצאת');
 assert.equal(s.payloads[0].symbol,'CRWV');assert.equal(s.payloads[0].useServerMarket,true);assert.equal(s.payloads[0].chartControl,false);
 assert.ok(actions.some(a=>a.type==='trendlines'));assert.ok(actions.some(a=>a.type==='tradelevels'));
});
test('hypothetical scanner and compounding lessons reach chat without an incidental chart attachment',async()=>{
 for(const q of ['בחן מועמד לסורק על סמך נתונים היפותטיים: MA20=28, MA150=35 ותבנית waiting. אל תניח נתונים נוספים.','אתגר לימודי: חשב ריבית דריבית ב־8% ואינפלציה ב־3%. אל תבטיח תשואה ואל תשנה את כללי הסורק.']){
  const s=setup();s.ctx.parseChartCommand=parseChartCommand;s.ctx.requestsChartControl=requestsChartControl;s.ctx.loaded=analysisData();s.ctx.currentContext=()=>s.ctx.loaded.context;
  s.ctx.runChatActions=async()=>assert.fail('learning question must not operate on chart');
  await s.ctx.ask(q);assert.equal(s.calls(),1);const sent=s.payloads[0];
  assert.equal(sent.source,'none');assert.equal(sent.useServerMarket,false);assert.equal(sent.chartToolReceipt,'');assert.equal(sent.bars,null);
  assert.doesNotMatch(s.bubbles[1].textContent,/הבקשה כוללת הוראה לא לבצע פעולה/);
 }
});

test('a scanner request drops the selected chart, its receipt and history without deleting the conversation',async()=>{
 const s=setup();s.ctx.loaded=analysisData('ACMR');s.ctx.currentContext=()=>s.ctx.loaded.context;
 s.ctx.conversation=[{role:'user',content:'ACMR old levels',chartContext:{symbol:'ACMR',source:'Twelve Data'}}];
 await s.ctx.ask('אני רוצה שתתן לי שלוש מניות לשורט או לונג');
 assert.equal(s.payloads.length,1);const p=s.payloads[0];assert.equal(p.symbol,undefined);assert.equal(p.history,undefined);assert.equal(p.useServerMarket,undefined);assert.equal(p.scannerContext,undefined);assert.ok(s.ctx.conversation.length>=1);
});
test('the reported write-two-stocks request reaches discovery with or without an open chart',async()=>{
 for(const attached of [false,true]){
  const s=setup();if(attached){s.ctx.loaded=analysisData('ACMR');s.ctx.currentContext=()=>s.ctx.loaded.context;}
  s.ctx.parseChartCommand=parseChartCommand;
  s.ctx.conversation=[{role:'assistant',content:'אין לי נתונים על המניה הקודמת',chartContext:{symbol:'ACMR',source:'Twelve Data'}}];
  s.ctx.runChatActions=async()=>assert.fail('discovery must not load the selected chart');
  await s.ctx.ask('תרשום לי 2 מניות להשקיע לטווח של חודש מניות לונג');
  assert.equal(s.payloads.length,1);
  assert.equal(s.payloads[0].symbol,undefined);assert.equal(s.payloads[0].useServerMarket,undefined);assert.equal(s.payloads[0].history,undefined);
  assert.equal(s.payloads[0].webSearch,false);assert.equal(s.payloads[0].message,'תרשום לי 2 מניות להשקיע לטווח של חודש מניות לונג');
 }
});
test('switching named stocks loads the new asset and preserves the same conversation',async()=>{
 const s=setup();let stayedInChat=false;s.ctx.document.querySelector=selector=>{assert.equal(selector,'[data-tab="chat"]');return {click(){stayedInChat=true}}};s.ctx.chartSymbol=s.ctx.$('symbol');s.ctx.chartSymbol.value='ACMR';s.ctx.normSymbol=()=>s.ctx.chartSymbol.value;
 s.ctx.loaded=analysisData('ACMR');s.ctx.currentContext=()=>s.ctx.loaded.context;
 s.ctx.conversation=[{role:'user',content:'על ACMR',chartContext:{symbol:'ACMR',source:'Twelve Data'}}];
 await s.ctx.ask('מה דעתך על טסלה?');
 assert.equal(s.payloads.length,1);const p=s.payloads[0];assert.equal(p.symbol,'NASDAQ:TSLA');assert.equal(p.useServerMarket,true);assert.equal(s.ctx.loaded.symbol,'NASDAQ:TSLA');assert.equal(stayedInChat,true);assert.ok(p.history.some(m=>m.content==='על ACMR'));
});
test('failed stock switching never sends the previous asset to the model',async()=>{
 const s=setup();s.ctx.chartSymbol=s.ctx.$('symbol');s.ctx.chartSymbol.value='ACMR';s.ctx.normSymbol=()=>s.ctx.chartSymbol.value;s.ctx.loaded=analysisData('ACMR');s.ctx.loadMarketData=async()=>{throw Error('new asset unavailable')};
 await s.ctx.ask('מה דעתך על TSLA');assert.equal(s.payloads.length,0);assert.match(s.bubbles[1].textContent,/new asset unavailable/);
});


test('scanner answers do not show stale-chart warnings and retain licensed history provenance',async()=>{
 const s=setup();s.ctx.loaded=analysisData('ACMR');s.ctx.currentContext=()=>s.ctx.loaded.context;
 s.ctx.fetch=async()=>({ok:true,json:async()=>({answer:'AMD, TSLA, ACMR — מועמדות למעקב.',source:'Twelve Data'})});
 await s.ctx.ask('תן לי שלוש מניות ללונג או שורט');
 assert.equal(s.ctx.lastReplyParts.after,'');assert.equal(s.ctx.conversation.at(-1).chartContext.source,'Twelve Data');assert.doesNotMatch(s.bubbles[1].textContent,/הגרף השתנה/);
});

test('ambiguous or negated asset requests do not switch the chart before clarification',async()=>{
 for(const question of ['אפל TSLA','אל תנתח TSLA','אל תשווה בין META לבין NVDA']){
  const s=setup();s.ctx.parseChartCommand=parseChartCommand;s.ctx.chartSymbol=s.ctx.$('symbol');s.ctx.chartSymbol.value='AAPL';s.ctx.normSymbol=()=>s.ctx.chartSymbol.value;s.ctx.loaded=analysisData('AAPL');let switched=0;s.ctx.runChatActions=async()=>{switched++;throw Error('must not switch')};
  await s.ctx.ask(question);assert.equal(switched,0);assert.equal(s.ctx.chartSymbol.value,'AAPL');assert.equal(s.calls(),0);
 }
});
test('more-candidate requests send bounded prior context for exclusions while ordinary discovery stays isolated',async()=>{
 const s=setup();s.ctx.conversation=[{role:'assistant',content:'AMD, ACMR, TSLA',chartContext:{source:'Twelve Data'}}];await s.ctx.ask('תן לי עוד שלוש מניות אחרות');assert.equal(s.payloads.length,1);assert.ok(s.payloads[0].history.some(m=>m.content==='AMD, ACMR, TSLA'));assert.equal(s.payloads[0].symbol,undefined);
});


test('bare selection goals and short follow-ups use discovery without touching the selected chart',async()=>{
 for(const question of ['מניות ללונג','עוד שתיים']){
  const s=setup();s.ctx.conversation=[{role:'user',content:'רשום לי שתי מניות ללונג'},{role:'assistant',content:'AMD, TSLA',chartContext:{source:'Twelve Data'}}];
  s.ctx.runChatActions=()=>assert.fail('must not switch chart');await s.ctx.ask(question);assert.equal(s.payloads.length,1);assert.equal(s.payloads[0].symbol,undefined);
  if(question==='עוד שתיים')assert.ok(s.payloads[0].history.length);
 }
});
test('verified-data recovery is displayed without claiming a model completed the analysis',async()=>{
 const s=setup();let status;s.ctx.setAiStatus=text=>status=text;
 s.ctx.fetch=async()=>({ok:true,json:async()=>({answer:'סיכום נתונים מאומתים: TEST $100',answerMode:'verified-data',modelUnavailable:true,source:'Twelve Data',provider:'openai',credits:{charged:0,remaining:10}})});
 await s.ctx.ask('מניות ללונג');assert.match(s.bubbles[1].textContent,/TEST/);assert.match(status,/ניתוח AI לא הושלם/);assert.doesNotMatch(status,/AI שיחתי מחובר/);
});

test('expired subscription during chart preparation offers plans without false missing-candle recovery',async()=>{
 for(const command of [false,true]){
  const s=setup(),destinations=[];
  s.ctx.location={assign:url=>destinations.push(url)};
  const denied=subscriptionAccessError({status:402},{code:'subscription_required',error:'תקופת הניסיון הסתיימה.'});
  s.ctx.loadMarketData=async()=>{throw denied};
  if(command){s.ctx.parseChartCommand=parseChartCommand;s.ctx.runChatActions=async()=>{throw denied};}
  await s.ctx.ask('תנתח את הגרף הנוכחי והצג נקודת כניסה וסטופ־לוס עם התנאים לתרחיש');
  assert.equal(s.calls(),0);assert.equal(s.ctx.chatBusy,false);assert.equal(s.button.disabled,false);
  assert.deepEqual(destinations,['/subscription.html']);
  const bubble=s.bubbles.at(-1);assert.equal(bubble.textContent,'תקופת הניסיון הסתיימה.');
  assert.equal(bubble.children.length,1);assert.equal(bubble.children[0].href,'/subscription.html');
  assert.doesNotMatch(bubble.textContent,/אין עדיין נרות|טעינת הנתונים לא הצליחה/);
  assert.match(s.message.value,/תנתח/);
 }
});
test('subscription denial from normal chat redirects without reopening a model retry',async()=>{
 const s=setup(),destinations=[];s.ctx.location={assign:url=>destinations.push(url)};
 s.ctx.fetch=async()=>Response.json({code:'subscription_required',error:'תקופת הניסיון הסתיימה.'},{status:402});
 await s.ctx.ask('מה ההבדל בין מניה לאגח?');
 assert.deepEqual(destinations,['/subscription.html']);assert.equal(s.bubbles.at(-1).children.length,1);assert.equal(s.ctx.chatBusy,false);
});

test('resending an uncertain question checks its original status without preparing data or posting again',async()=>{
 const s=setup();s.ctx.authState.memberId='member-one';let posts=0,gets=0,id;
 s.ctx.fetch=async(url,options)=>{
  if(options.method==='POST'){posts++;id=JSON.parse(options.body).requestId;throw Error('response lost')}
  gets++;assert.ok(url.includes(encodeURIComponent(id)));assert.equal(options.cache,'no-store');return Response.json({code:'chat_request_processing',error:'Still processing',request:{id,state:'processing'}},{status:409});
 };
 await s.ctx.ask('Explain moving averages');
 s.ctx.loadMarketData=()=>assert.fail('status checks cannot load a provider');
 await s.ctx.ask('Explain moving averages');
 assert.equal(posts,1);assert.equal(gets,1);assert.equal(s.bubbles.at(-1).children[2].textContent,'בדוק את מצב הבקשה');assert.ok(s.ctx.chatRequests.find('member-one','Explain moving averages'));
});
test('a saved answer is recovered after a response loss without re-executing chart actions',async()=>{
 const s=setup();s.ctx.authState.memberId='member-one';let posts=0,gets=0,id;
 s.ctx.fetch=async(_url,options)=>{
  if(options.method==='POST'){posts++;id=JSON.parse(options.body).requestId;throw Error('response lost')}
  gets++;return Response.json({answer:'Recovered answer',actions:[{type:'indicator',indicator:'MA20',enabled:true}],request:{id,state:'completed',replayed:true},credits:{charged:0,originalCharged:4}});
 };
 await s.ctx.ask('Explain moving averages');s.ctx.runChatActions=()=>assert.fail('a recovered answer cannot repeat local tools');
 await s.ctx.ask('Explain moving averages');
 assert.equal(posts,1);assert.equal(gets,1);assert.match(s.bubbles.at(-1).textContent,/Recovered answer/);assert.equal(s.ctx.chatRequests.find('member-one','Explain moving averages'),undefined);
});
test('a not-yet-found delivery is explicitly resent with the original ID and payload',async()=>{
 const s=setup();s.ctx.authState.memberId='member-one';const posts=[];
 s.ctx.fetch=async(_url,options)=>{
  if(options.method==='POST'){posts.push(JSON.parse(options.body));if(posts.length===1)throw Error('delivery uncertain');return Response.json({answer:'Completed',request:{state:'completed'}})}
  return Response.json({code:'chat_request_not_found',request:{state:'not_found'}},{status:404});
 };
 await s.ctx.ask('Explain moving averages');await s.ctx.ask('Explain moving averages');
 s.bubbles.at(-1).children[2].click();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(posts.length,2);assert.deepEqual(posts[1],posts[0]);
});
test('a failed chart analysis keeps the execution log collapsed and reports only confirmed partial work',async()=>{
 const doc={documentElement:{lang:'he'},createElement:tag=>node(tag),createTextNode:value=>node('#text',value)};
 function node(tag,value=''){
  return {tagName:tag,ownerDocument:doc,children:[],value,open:false,
   append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items;this.value=''},
   get textContent(){return this.value+this.children.map(child=>child.textContent).join('')},
   set textContent(text){this.value=text;this.children=[]}};
 }
 for(const changed of [false,true]){
  const s=setup();let rendered;
  s.ctx.parseChartCommand=parseChartCommand;
  const receipt=['תמונת המחקר עודכנה בשרת.','נוספו 2 סימוני מחקר.','סומנו 5 סימוני מחקר.'].join('\n');
  s.ctx.runChatActions=async()=>({changed,messages:[receipt]});
  s.ctx.renderChatReply=(_bubble,parts)=>{rendered=node('div');renderChatReply(rendered,parts)};
  s.ctx.fetch=async()=>Response.json({code:'chat_request_not_found',request:{state:'not_found'}},{status:404});
  await s.ctx.ask('תנתח את הגרף הנוכחי והצג נקודת כניסה וסטופ־לוס');
  const body=rendered.children[0],visible=body.children[0],details=body.children.find(child=>child.tagName==='details');
  assert.match(visible.textContent,/לא התקבל ניתוח/);
  assert.doesNotMatch(visible.textContent,/סימוני מחקר|בשרת|מזהה בקשה/);
  assert.equal(visible.textContent.includes('הגרף עודכן'),changed);
  assert.ok(details);assert.equal(details.open,false);assert.match(details.textContent,/נוספו 2 סימוני מחקר/);
  assert.equal(s.message.value,'תנתח את הגרף הנוכחי והצג נקודת כניסה וסטופ־לוס');
  assert.equal(s.ctx.conversation.length,0);
 }
});
test('the chart conclusion appears before the entry and stop card',()=>{
 const s=setup(),bubble={children:[{textContent:'כרגע ממתינים לאישור פריצה.'}],append(child){this.children.push(child)}};
 s.ctx.scenarioBubbles=new Map();s.ctx.renderScenario=(section)=>{section.textContent='כניסה: 100 · סטופ: 95'};
 vm.runInContext(source.slice(source.indexOf('function appendScenario('),source.indexOf("window.addEventListener('asaf:language'")),s.ctx);
 s.ctx.appendScenario(bubble,{available:true});
 assert.equal(bubble.children[0].textContent,'כרגע ממתינים לאישור פריצה.');
 assert.equal(bubble.children[1].className,'chat-entry-stop');assert.match(bubble.children[1].textContent,/כניסה: 100/);
});
test('missing-delivery errors use the current interface language without exposing request internals',async()=>{
 for(const language of Object.keys(chatPresentationCopy)){
  const s=setup();s.ctx.document.documentElement={lang:language};
  s.ctx.fetch=async()=>Response.json({code:'chat_request_not_found',request:{state:'not_found'}},{status:404});
  await s.ctx.ask('Explain moving averages');
  assert.equal(s.ctx.lastReplyParts.answer,'⚠️ '+chatPresentationCopy[language].missingDelivery);
  if(language!=='en')assert.doesNotMatch(s.ctx.lastReplyParts.answer,/No analysis was received/);
  assert.doesNotMatch(s.ctx.lastReplyParts.answer,/מזהה|בשרת|request ID|server/i);
 }
});
test('Spanish and Arabic partial chart completion and missing delivery use the selected language',async()=>{
 const expected={
  es:'⚠️ El gráfico se actualizó, pero el análisis de IA no se completó. No se recibió un análisis para esta solicitud. Puedes volver a intentarlo.',
  ar:'⚠️ تم تحديث الرسم البياني، لكن تحليل الذكاء الاصطناعي لم يكتمل. لم يتم استلام تحليل لهذا الطلب. يمكنك المحاولة مرة أخرى.'
 };
 for(const [language,answer] of Object.entries(expected)){
  const s=setup();s.ctx.authState.memberId='member-locale-test';s.ctx.document.documentElement={lang:language};s.ctx.parseChartCommand=parseChartCommand;
  s.ctx.runChatActions=async()=>({changed:true,messages:['תמונת המחקר עודכנה בשרת.']});
  s.ctx.fetch=async()=>Response.json({code:'chat_request_not_found',request:{state:'not_found'}},{status:404});
  await s.ctx.ask('תנתח את הגרף הנוכחי והצג נקודת כניסה וסטופ־לוס');
  assert.equal(s.ctx.lastReplyParts.answer,answer);
  assert.doesNotMatch(s.ctx.lastReplyParts.answer,/[\u0590-\u05ff]|The chart was updated|No analysis was received/);
  assert.ok(s.ctx.chatRequests.find(s.ctx.authState.memberId,'תנתח את הגרף הנוכחי והצג נקודת כניסה וסטופ־לוס'));
 }
});
test('Send accepts the validated credit quote without a popup and preserves one request ID for recovery',async()=>{
 const s=setup();s.ctx.authState.memberId='member-one';const payloads=[];
 s.ctx.window.confirm=()=>assert.fail('Sending a chat request must not open a confirmation popup');
 s.ctx.fetch=async(_url,options)=>{
  payloads.push(JSON.parse(options.body));
  if(payloads.length===1)return Response.json({code:'credit_consent_required',maxCredits:4},{status:428});
  throw Error('response lost after sending');
 };
 await s.ctx.ask('Explain moving averages');
 assert.equal(payloads.length,2);assert.equal(payloads[0].requestId,payloads[1].requestId);assert.equal(payloads[1].creditConsent,4);assert.ok(s.ctx.chatRequests.find('member-one','Explain moving averages'));
});
test('a quoted customer request reaches its answer directly without a confirmation dialog',async()=>{
 const s=setup();const payloads=[];s.ctx.window.confirm=()=>assert.fail('Unexpected credit popup');
 s.ctx.fetch=async(_url,options)=>{
  payloads.push(JSON.parse(options.body));
  return payloads.length===1?Response.json({code:'credit_consent_required',maxCredits:4},{status:428}):Response.json({answer:'Market research answer.',credits:{charged:4,remaining:46}});
 };
 await s.ctx.ask('What affects the stock market?');
 assert.equal(payloads.length,2);assert.equal(payloads[1].creditConsent,4);assert.equal(payloads[0].requestId,payloads[1].requestId);assert.match(s.bubbles.at(-1).textContent,/Market research answer/);
});
test('reload recovery retains only account-scoped metadata and retrieves the answer without a POST',async()=>{
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
 const before=createChatRequestTracker({storage}),payload={message:'Explain moving averages',language:'he',bars:[{secret:'chart-data'}],history:['private-history'],image:'private-image'};
 before.remember(payload,'member-one');assert.doesNotMatch([...values.values()].join(''),/chart-data|private-history|private-image/);
 const s=setup();s.ctx.authState.memberId='member-one';s.ctx.chatRequests=createChatRequestTracker({storage});assert.equal(s.ctx.chatRequests.find('another-member',payload.message),undefined);
 s.ctx.fetch=async(url,options)=>{assert.equal(options.method,undefined);assert.ok(url.includes(payload.requestId));return Response.json({answer:'Recovered after reload',request:{state:'completed',replayed:true}})};
 await s.ctx.ask(payload.message);assert.match(s.bubbles.at(-1).textContent,/Recovered after reload/);assert.equal(s.ctx.chatRequests.list('member-one').length,0);
});

test('unsupported interval recovery opens and loads daily from chat without sending to the model',async()=>{
 const s=setup();const interval=s.ctx.$('marketInterval');interval.value='intraday';
 const actions=[];
 s.ctx.loadMarketData=async()=>{throw Object.assign(Error('טווח הזמן אינו כלול בחיבור הנתונים הנוכחי. בחר טווח נתמך.'),{code:'chart_interval_unsupported'})};
 s.ctx.document.querySelector=selector=>({click(){actions.push(selector)}});
 interval.dispatchEvent=e=>actions.push(e.type);
 s.ctx.$('marketFetch').click=()=>actions.push('load:'+interval.value);
 const question='נתח את הגרף הנוכחי והצג נקודת כניסה וסטופ־לוס';
 await s.ctx.ask(question);
 const recovery=s.bubbles[1].children.find(x=>x.className==='chat-daily-chart-recovery');
 assert.equal(s.calls(),0);assert.ok(recovery);
 assert.equal(s.message.value,question);
 assert.equal(s.bubbles[1].children.some(x=>x.textContent==='נסה שוב בבחירה הנוכחית'),false);
 recovery.click();
 assert.deepEqual(actions,['change','[data-tab="charts"]','load:1day']);
 assert.equal(interval.focused,true);
 assert.equal(s.message.value,question);assert.equal(s.calls(),0);
});

test('daily asset resolution loads Micron then Apple and keeps the follow-up on Apple when the visible chart changes',async()=>{
 const s=setup();s.ctx.chartSymbol.value='ACMR';s.ctx.normSymbol=()=>s.ctx.chartSymbol.value;
 s.ctx.loaded=analysisData('ACMR');s.ctx.currentContext=()=>s.ctx.loaded.context;
 const sent=[];s.ctx.fetch=async(_url,options)=>{sent.push(JSON.parse(options.body));return Response.json({answer:'Verified fixture answer'})};
 await s.ctx.ask('מה אתה חושב על מיקרון?');
 assert.equal(sent.at(-1).symbol,'NASDAQ:MU');assert.equal(sent.at(-1).useServerMarket,true);
 await s.ctx.ask('ומה עם AAPL?');
 assert.equal(sent.at(-1).symbol,'NASDAQ:AAPL');
 s.ctx.chartSymbol.value='NVDA';s.ctx.loaded=analysisData('NVDA');
 await s.ctx.ask('ומה הסטופ שלה?');
 assert.equal(sent.at(-1).symbol,'NASDAQ:AAPL');assert.equal(s.ctx.loaded.symbol,'NASDAQ:AAPL');
 assert.ok(sent.at(-1).history.some(turn=>turn.content==='מה אתה חושב על מיקרון?'));
});

for(const commandText of ['נתח את מיקרון','Analyze MICRON','Analyze NVIDIA'])test('catalogue-only company chart commands '+commandText+' reach the correct data without an unresolved-parser dead end',async()=>{
 const s=setup();s.ctx.parseChartCommand=parseChartCommand;s.ctx.chartSymbol.value='AAPL';s.ctx.normSymbol=()=>s.ctx.chartSymbol.value;
 s.ctx.loaded=analysisData('AAPL');s.ctx.currentContext=()=>s.ctx.loaded.context;
 s.ctx.fetch=async(_url,options)=>{s.payloads.push(JSON.parse(options.body));return Response.json({answer:'Verified fixture analysis'})};
 await s.ctx.ask(commandText);assert.ok(s.payloads.length,s.bubbles.map(b=>b.textContent).join(' | '));assert.equal(s.payloads.at(-1).symbol,commandText==='Analyze NVIDIA'?'NASDAQ:NVDA':'NASDAQ:MU');assert.equal(s.payloads.at(-1).useServerMarket,true);
});

test('unknown and ambiguous company names ask for a precise symbol without fetching or changing the visible stock',async()=>{
 for(const question of ['מה דעתך על חברהלאקיימת?','מה דעתך על First Bancorp?']){
  const s=setup();let loads=0;s.ctx.loadMarketData=async()=>{loads++;throw Error('must not load')};
  await s.ctx.ask(question);assert.equal(loads,0);assert.equal(s.calls(),0);assert.equal(s.ctx.chartSymbol.value,'AAPL');assert.match(s.bubbles.at(-1).textContent,/סימול/);
 }
});

test('Israeli company research and its follow-up never load the unrelated US chart or attach its private history',async()=>{
 const s=setup();s.ctx.loaded=analysisData('AAPL');s.ctx.currentContext=()=>assert.fail('must not attach US chart');s.ctx.loadMarketData=()=>assert.fail('must not load an Israeli chart');s.ctx.chartAttachment=()=>assert.fail('must not capture a US chart');
 s.ctx.conversation=[{role:'user',content:'My portfolio is PRIVATE_PORTFOLIO'}];
 const sent=[];s.ctx.fetch=async(_url,options)=>{sent.push(JSON.parse(options.body));return Response.json({answer:'Company research',source:'none'})};
 await s.ctx.ask('מה דעתך על לאומי?');assert.equal(sent.length,1);assert.equal(sent[0].symbol,undefined);assert.equal(sent[0].history,undefined);
 await s.ctx.ask('מה הדוחות שלה?');assert.equal(sent.length,2);assert.deepEqual(sent[1].history,[{role:'user',content:'מה דעתך על לאומי?'}]);
 assert.doesNotMatch(JSON.stringify(sent),/PRIVATE_PORTFOLIO|AAPL|bars|chartSettings|receivedAt/);
});

test('Israeli stock levels and chart screenshots explain the missing market coverage without consuming a chat request',async()=>{
 for(const [question,extra] of [['איפה הכניסה והסטופ של לאומי?',{}],['מה דעתך על טבע?',{image:'data:image/png;base64,fixture'}]]){
  const s=setup();s.ctx.loadMarketData=()=>assert.fail('no unsupported chart fetch');
  await s.ctx.ask(question,extra);assert.equal(s.calls(),0);assert.match(s.bubbles.at(-1).textContent,/תל אביב/);
 }
});

test('Explicit comparisons load both server snapshots without switching the chart and retain group context',async()=>{
 const s=setup(),seen=[],asks=[];
 const initial=s.ctx.chartSymbol.value;
 s.ctx.runChatActions=async()=>{throw Error('should not switch charts')};
 s.ctx.fetch=async(url,options)=>{
  const p=JSON.parse(options.body);
  if(url.endsWith('/public-market')){
   seen.push(p.symbol);
   return {ok:true,json:async()=>({source:'Twelve Data',presentation:'server-raster',symbol:p.symbol.split(':').at(-1),interval:'1day',candleCount:200,receivedAt:'2026-12-17T21:15:00Z'})};
  }
  asks.push(p);
  return {ok:true,json:async()=>({answer:'AAPL vs TSLA',source:'Twelve Data'})};
 };
 await s.ctx.ask('מה דעתך על אפל לעומת TSLA?');
 assert.deepEqual(seen,['NASDAQ:AAPL','NASDAQ:TSLA']);
 assert.equal(asks.length,1);
 assert.equal(asks[0].compareRefs.length,2);
 assert.equal(asks[0].bars,undefined);
 await s.ctx.ask('ומי מהן פחות מסוכנת?');
 assert.equal(asks.length,2,s.bubbles.at(-1).textContent);
 assert.deepEqual(asks[1].compareRefs,asks[0].compareRefs);
 await s.ctx.ask('ומה הסטופ שלה?');
 assert.equal(asks.length,2);
 assert.equal(seen.length,4);
 assert.equal(s.ctx.chartSymbol.value,initial);
});

test('A short clarification continues the stop question and expires with the conversation',async()=>{
 for(const choice of ['אפל','AAPL','הראשונה']){
  const s=setup();
  s.ctx.conversation=[{role:'user',content:'AAPL מול META'}];
  await s.ctx.ask('ומה הסטופ שלה?');
  assert.equal(s.calls(),0);
  await s.ctx.ask(choice);
  assert.equal(s.payloads.at(-1)?.message,'ומה הסטופ של AAPL?',s.bubbles.at(-1).textContent);
 }
 const s=setup();
 s.ctx.conversation=[{role:'user',content:'AAPL מול META'}];
 await s.ctx.ask('ומה הסטופ שלה?');
 s.ctx.conversationEpoch++;s.ctx.conversation=[];
 await s.ctx.ask('AAPL');
 assert.equal(s.payloads.at(-1)?.message,'AAPL');
});

test('a historical event and both follow-ups send only the subject and time clarification, even with an open chart',async()=>{
 for(const symbol of ['הנאסד״ק','ATR','EMA','OPEN','AHL.PR.F','TASE:TEVA']){
  const s=setup(),requests=[];
  s.ctx.loaded=analysisData('MSFT','Intrinio');
  s.ctx.currentContext=()=>assert.fail('no chart data for historical research');
  s.ctx.loadMarketData=()=>assert.fail('no unrelated market calls');
  s.ctx.runChatActions=()=>assert.fail('no chart commands');
  s.ctx.fetch=async(url,options)=>{
   assert.equal(url,'/.netlify/functions/free-chat');
   requests.push(JSON.parse(options.body));
   return Response.json({answer:'PRIVATE_DRAFT',source:'none'});
  };
  s.ctx.conversation=[{role:'user',content:'My portfolio contains PRIVATE_HOLDINGS'}];
  const first='מתי '+symbol+' ירדה ב־20% מהשיא?',last='לפעם האחרונה';
  for(const question of [first,last,'למה אתה לא מחפש באינטרנט ?'])await s.ctx.ask(question);
  assert.equal(requests.length,3,symbol+' '+s.bubbles.at(-1)?.textContent);
  assert.equal(requests[0].history,undefined);
  assert.deepEqual(requests[1].history,[{role:'user',content:first}]);
  assert.deepEqual(requests[2].history,[{role:'user',content:first},{role:'user',content:last}]);
  assert.doesNotMatch(JSON.stringify(requests),/PRIVATE_|MSFT|Intrinio|chartContext|chartToolReceipt|bars/);
 }
});

test('issuer question clarifies an unselected default and accepts a ticker-only reply',async()=>{
 const s=setup();
 s.ctx.document.documentElement={lang:'he'};
 await s.ctx.ask('מה המניה הזאת עושה');
 assert.equal(s.calls(),0);
 await s.ctx.ask('INDO');
 assert.equal(s.payloads[0].message,'מה המניה הזאת עושה (INDO)');
 assert.ok(!s.payloads[0].bars);
});
test('issuer question includes selected ticker without forwarding the chart',async()=>{
 const s=setup();
 s.ctx.loaded=analysisData('AAPL');
 await s.ctx.ask('מה המניה הזאת עושה');
 assert.equal(s.payloads[0].message,'מה המניה הזאת עושה (AAPL)');
 assert.ok(!s.payloads[0].bars);
});

test('a second and third impact question keep the original event across a cited reply',async()=>{
 const s=setup(),sent=[];
 s.ctx.fetch=async(url,options)=>{sent.push(JSON.parse(options.body));return Response.json({answer:'PRIVATE_DRAFT',source:'none'})};
 const first='מה יקרה אם הפד יוריד ריבית?';
 for(const q of [first,'ומה יקרה לשאר השוק','איך זה ישפיע על הבנקים?'])await s.ctx.ask(q);
 assert.equal(sent.length,3,s.bubbles.at(-1)?.textContent);
 for(const turn of sent.slice(1)){
  assert.deepEqual(turn.history,[{role:'user',content:first}]);
  assert.doesNotMatch(JSON.stringify(turn),/PRIVATE_DRAFT|chartContext|AAPL|bars/);
 }
});
test('a completed no-citation result is not displayed as pending',async()=>{
 const s=setup();s.ctx.authState.memberId='owner';
 s.ctx.fetch=async()=>Response.json({code:'owner_web_no_citations',error:'אין מקור מאומת'},{status:502});
 await s.ctx.ask('מה היה בשוק אתמול');
 assert.equal(s.ctx.chatRequests.find('owner','מה היה בשוק אתמול'),undefined);
 assert.doesNotMatch(s.bubbles[1].children.map(c=>c.textContent).join(' '),/בדוק את מצב|עדיין בעיבוד/);
});

test('clarifications preserve the issuer through a third market question',async()=>{
 const s=setup(),sent=[];
 s.ctx.fetch=async(url,options)=>{sent.push(JSON.parse(options.body));return Response.json({answer:'PRIVATE_DRAFT',source:'none'})};
 const first='מה יקרה למניית LMT אם תפרוץ מלחמה?',detail='המלחמה שפרצה היום עם אירן';
 for(const q of [first,detail,'ומה יקרה לשאר השוק'])await s.ctx.ask(q);
 assert.equal(sent.length,3,s.bubbles.at(-1)?.textContent);
 assert.deepEqual(sent[1].history,[{role:'user',content:first}]);
 assert.deepEqual(sent[2].history,[first,detail].map(content=>({role:'user',content})));
 assert.doesNotMatch(JSON.stringify(sent.slice(1)),/PRIVATE_DRAFT|chartContext|AAPL|bars/);
});
