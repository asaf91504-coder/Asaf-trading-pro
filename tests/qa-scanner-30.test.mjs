import assert from 'node:assert/strict';
import test from 'node:test';
import {screenResult,scanFile} from '../scanner-core.mjs';
import {readFileSync} from 'node:fs';
import {createTranslator,languageNames} from '../interface-language.mjs';
import {launchTranslations} from '../launch-translations.mjs';
import {mountVentureScanner} from '../venture-scanner-ui.mjs';

function record(change = {}, extra = {}) {
 const summary={close:15,aboveMA20:true,volumeRatio:2,atrPercent:4,breakout20:true,rsi14:58,macd:0.8,macdSignal:0.3,stochasticK:65,stochasticD:51,obv:200,obvPrevious:100,adx14:32,plusDI14:30,minusDI14:18,supertrend:13,supertrendDirection:'up',...change};
 return {symbol:'QA',summary,bars:[{close:14},{close:summary.close}],fundamentals:{status:'available',source:'Twelve Data',currency:'USD',symbol:'QA',marketCap:1e9,receivedAt:new Date().toISOString()},research:{available:true,candidates:[{kind:'doubleBottom',stage:'crossed',scenario:{side:'long',movePercent:15,riskReward:2}}]},...extra};
}
const filterCases=[
 ['passes defaults',{},{},null],
 ['excludes price equal to threshold',{close:5},{},/מחיר/],
 ['accepts market-cap equality',{},{minMarketCap:1e9},null],
 ['rejects stale fundamentals',{},{minMarketCap:1e9},/פג תוקף/,{fundamentals:{...record().fundamentals,receivedAt:'2026-01-01T00:00:00.000Z'}}],
 ['reports below-threshold cap',{},{minMarketCap:1000000001},/מתחת ל/],
 ['excludes close equal to or under MA20',{aboveMA20:false},{},/MA20/],
 ['does not treat missing relative volume as zero',{volumeRatio:null},{minVolume:0},/מחזור חסר/],
 ['requires relative volume strictly above average for rising-volume rule',{volumeRatio:1},{risingVolume:true},/ממוצע 20/],
 ['reports missing ATR',{atrPercent:null},{minATR:4},/ATR/],
 ['requires a completed closing breakout when requested',{breakout20:false},{breakout20:true},/שיא 20/],
 ['rejects reversed RSI bounds',{},{rsiEnabled:true,minRSI:75,maxRSI:20},/טווח RSI/],
 ['rejects MACD equal to its signal',{macdSignal:0.8},{macdAboveSignal:true},/MACD/],
 ['reports missing stochastic data',{stochasticD:null},{stochasticAboveSignal:true},/Stochastic/],
 ['rejects unchanged OBV',{obvPrevious:200},{obvRising:true},/OBV/],
 ['reports insufficient ADX history',{adx14:null},{adxEnabled:true},/ADX14/],
 ['rejects a DMI tie',{minusDI14:30},{diDirection:'up'},/DMI/],
 ['rejects the opposite Supertrend direction',{},{supertrendDirection:'down'},/Supertrend/],
 ['accepts an exact 15% measured move and 2R when already crossed',{},{scenarioSide:'long',crossedOnly:true,minMeasuredMove:15,minScenarioRR:2},null],
];
for(const [label,delta,filters,rejection,extra] of filterCases)test('scanner filter: '+label,()=>{
 const out=screenResult(record(delta,extra),filters);
 assert.equal(out.matches,!rejection);
 if(rejection){assert.equal(out.reasons.length,1);assert.match(out.reasons[0],rejection);}
 else assert.deepEqual(out.reasons,[]);
});

class Elem extends EventTarget {
 constructor(tag=''){super();this.tagName=tag;this.children=[];this.textContent='';this.hidden=false;this.disabled=false;this.checked=false;this.value='';this.style={};this.classList={add(){}};}
 append(...kids){this.children.push(...kids);}
 replaceChildren(...kids){this.children=kids;}
 closest(kind){return this[kind]??=new Elem(kind);}
 querySelectorAll(){return [];}
 before(node){this.previous=node;}
 after(node){this.next=node;}
 setAttribute(key,value){this[key]=value;}
 focus(options){this.focusOptions=options;this.focusCount=(this.focusCount||0)+1;}
 scrollIntoView(options){(this.scrollCalls??=[]).push(options);}
 click(){return this.onclick?.();}
}
const json=(data,ok=true)=>({ok,json:async()=>data});
const derived=(symbol='QA',matches=true,metrics={})=>({symbol,asOf:'2026-11-18',presentation:'derived-only',metrics:{atrPercent:4,relativeVolume:2,aboveMA20:true,...metrics},patterns:[],screen:{matches,reasons:matches?[]:['filtered']},marketCapStatus:'available'});
function fixture(fetcher=async()=>json({records:[derived()]})){
 const elements=new Map();const calls=[],open=[];
 const $=id=>{if(!elements.has(id)){const node=new Elem(id);node.id=id;elements.set(id,node);}return elements.get(id);};
 const document=new EventTarget();document.getElementById=$;document.createElement=tag=>new Elem(tag);
 document.documentElement={lang:'he'};
 document.querySelector=()=>null;
 const headings=Array.from({length:15},()=>new Elem('th'));
 $('scanRows').closest('table').querySelectorAll=()=>headings;
 const window=new EventTarget();
 const prev={document:globalThis.document,window:globalThis.window,fetch:globalThis.fetch};
 Object.assign(globalThis,{document,window,fetch:async(url,options)=>{calls.push({url,options,body:options.body&&JSON.parse(options.body)});return fetcher(calls.at(-1),calls.length);}});
 let selected={minPrice:5};$('scanProviderSymbols').value=' QA ';$('scanSort').value='atr';
 mountVentureScanner({filters:()=>selected,openCharts:()=>open.push('chart')});
 window.addEventListener('asaf:open-provider-chart',event=>open.push(event.detail.symbol));
 function clickDoc(id){let ev=new Event('click');Object.defineProperty(ev,'target',{value:$(id)});document.dispatchEvent(ev);}
 return {$,window,calls,open,headings,setLanguage:(code,tr)=>{document.documentElement.lang=code;window.asafTranslate=tr;window.dispatchEvent(new Event('asaf:language'));},clickDoc,scan:()=>$('scanProvider').click(),update:()=>$('scanClear').previous.click(),status:()=>$('scanDiscoverStatus').textContent,rows:()=>$('scanRows').children,filters:v=>{selected=v;$('scanner').dispatchEvent(new Event('input'));},restore:()=>Object.assign(globalThis,prev)};
}
function ui(name,setup,body){test('scanner UI: '+name,async()=>{const f=fixture(setup);try{await body(f);}finally{f.restore();}});}
ui('initial empty state makes no provider request',undefined,async f=>{assert.match(f.rows()[0].children[0].textContent,/טרם הושלמה סריקה/);assert.equal(f.rows()[0].children[0].colSpan,15);assert.equal(f.calls.length,0);assert.equal(f.$('scanClear').previous.hidden,true);f.filters({minPrice:10});assert.equal(f.$('scanClear').previous.hidden,true);assert.doesNotMatch(f.$('scanSummary').textContent,/יש לעדכן מסננים/);});
ui('manual scanner strips whitespace and posts only chosen symbols',undefined,async f=>{f.$('scanProviderSymbols').value=' QA,  , SECOND , ';await f.scan();const {scanId,requestId,...selection}=f.calls[0].body;assert.match(scanId,/^[a-f0-9-]{36}$/);assert.match(requestId,/^[a-f0-9-]{36}$/);assert.notEqual(scanId,requestId);assert.deepEqual(selection,{symbols:['QA','SECOND'],filters:{minPrice:5},cachedOnly:false});assert.equal(f.calls[0].options.credentials,'same-origin');});
ui('over-limit manual selection rejects before network',undefined,async f=>{f.$('scanProviderSymbols').value=Array.from({length:11},(_,i)=>'QA'+i).join(',');await f.scan();assert.equal(f.calls.length,0);assert.match(f.status(),/1 עד 10/);assert.equal(f.$('scanProvider').disabled,false);});
ui('ignores unexpected raw provider row rather than rendering it',async()=>json({records:[{...derived('RAW'),presentation:'raw'},derived('QA')]}),async f=>{await f.scan();assert.equal(f.rows().length,1);assert.match(f.rows()[0].children[0].textContent,/^QA /);});
ui('match-only view hides rejected results and explains empty selection',async()=>json({records:[derived('QA',false)]}),async f=>{f.$('scanOnlyMatches').checked=true;await f.scan();assert.match(f.rows()[0].children[0].textContent,/אין התאמות/);assert.match(f.$('scanSummary').textContent,/0 התאמות/);});
ui('zero full matches still shows labelled long and short watch candidates',async()=>json({records:[
 {...derived('BULL',false),opportunities:[{side:'long',status:'watch',eligible:true,rank:60,reasons:['שווי שוק של מיליארד דולר לפחות לא אומת']}]},
 {...derived('BEAR',false),opportunities:[{side:'short',status:'watch',eligible:true,rank:55,reasons:['נדרש מחזור שוק מאוחד ומאומת מעל ממוצע 20 הימים']}]}
]}),async f=>{
 f.$('scanOnlyMatches').checked=true;await f.scan();
 const cards=f.$('scanShortlist').children.filter(n=>n.tagName==='article');assert.equal(cards.length,2);
 assert.match(cards[0].children[0].textContent,/BULL.*לונג.*מועמדת למעקב/);
 assert.match(cards[1].children[0].textContent,/BEAR.*שורט.*מועמדת למעקב/);
 assert.ok(cards[0].children.some(n=>/חסר לאישור.*שווי שוק/.test(n.textContent)));
 assert.match(f.$('scanSummary').textContent,/0 התאמות/);
 assert.match(f.rows()[0].children[0].textContent,/מועמדות למעקב מוצגות למעלה/);
 cards[1].children.at(-1).click();assert.deepEqual(f.open,['chart','BEAR']);
 f.filters({scenarioSide:'long'});assert.equal(f.$('scanShortlist').children.length,0);
});
ui('relative-volume sort ranks results rather than arrival order',async()=>json({records:[derived('LOW',true,{relativeVolume:1}),derived('HIGH',true,{relativeVolume:8})]}),async f=>{f.$('scanSort').value='volume';await f.scan();assert.match(f.rows()[0].children[0].textContent,/^HIGH /);});
ui('selected scanner result opens its exact symbol in chart',undefined,async f=>{await f.scan();f.rows()[0].children.at(-1).children[0].click();assert.deepEqual(f.open,['chart','QA']);});
for(const origin of ['table','card'])ui('research details from '+origin+' reveal the selected stock and close back to its button without a request',async()=>json({records:[{...derived(),opportunities:[{side:'long',status:'match',eligible:true,rank:90,reasons:[]}]}]}),async f=>{
 await f.scan();
 const trigger=origin==='table'?f.rows()[0].children.at(-1).children[1]:f.$('scanShortlist').children.find(n=>n.tagName==='article').children.find(n=>n.textContent==='פרטי מחקר');
 assert.equal(trigger['aria-controls'],'scanResearchDetails');
 const before=f.calls.length;trigger.click();
 const panel=f.$('scanResearchDetails');
 assert.equal(panel.hidden,false);assert.equal(panel.tabIndex,-1);assert.match(panel.children[0].textContent,/^QA /);
 assert.deepEqual(panel.focusOptions,{preventScroll:true});assert.deepEqual(panel.scrollCalls,[{block:'start'}]);
 f.setLanguage('en',text=>text);
 assert.equal(panel.focusCount,1);assert.equal(panel.scrollCalls.length,1,'language refresh must not move the viewport');
 panel.children.at(-1).click();
 assert.equal(panel.hidden,true);assert.deepEqual(f.$(trigger.id).focusOptions,{preventScroll:true});assert.deepEqual(f.$(trigger.id).scrollCalls,[{block:'center'}]);
 assert.equal(f.calls.length,before);
});
ui('heatmap opens the same dated scanner chart and clears account results on logout',async()=>json({records:[{...derived('HEAT',true,{dailyChangePercent:-2.25}),previousAsOf:'2026-11-17'},derived('MISSING')]}),async f=>{
 await f.scan();
 const root=f.$('scanSummary').next;
 const all=node=>[node,...node.children.flatMap(all)];
 const tiles=()=>all(root).filter(n=>n.className?.includes('rv-tile'));
 assert.equal(tiles().length,2);assert.ok(tiles()[0].children.some(n=>n.textContent.includes('-2.25%')));
 assert.ok(tiles()[1].children.some(n=>n.textContent==='—'));
 tiles()[0].click();assert.deepEqual(f.open,['chart','HEAT']);assert.equal(f.calls.length,1);
 f.filters({minPrice:25});assert.ok(all(root).some(n=>n.className==='rv-notice'));
 f.window.dispatchEvent(new Event('asaf:logout'));assert.equal(tiles().length,0);
});
ui('manual request failure re-enables controls and the next run succeeds',async(q,n)=>n===1?json({error:'OFFLINE'},false):json({records:[derived()]}),async f=>{await f.scan();assert.equal(f.status(),'OFFLINE');assert.equal(f.$('scanProvider').disabled,false);await f.scan();assert.match(f.status(),/1 תוצאות/);});
ui('failed cached refilter retains previous rows and can retry cache-only',async(q,n)=>n===2?json({error:'CACHE_UNAVAILABLE'},false):json({records:[derived()]}),async f=>{await f.scan();f.filters({minPrice:10});await f.update();assert.equal(f.status(),'CACHE_UNAVAILABLE');assert.match(f.rows()[0].children[0].textContent,/^QA /);await f.update();assert.equal(f.calls.length,3);assert.equal(f.calls[2].body.cachedOnly,true);assert.deepEqual(f.calls[2].body.symbols,['QA']);});
ui('changed filters during a slow result flag refresh as required',async()=>{await new Promise(resolve=>setImmediate(resolve));return json({records:[derived()]});},async f=>{const pending=f.scan();f.filters({minPrice:21});await pending;assert.match(f.status(),/המסננים השתנו/);});
ui('logout discards a delayed in-flight response',async()=>{await new Promise(resolve=>setImmediate(resolve));return json({records:[derived()]});},async f=>{const pending=f.scan();f.window.dispatchEvent(new Event('asaf:logout'));await pending;assert.match(f.rows()[0].children[0].textContent,/טרם הושלמה סריקה/);assert.equal(f.$('scanClear').previous.hidden,true);assert.equal(f.$('scanProvider').disabled,false);});
test('scanner CSV: rejects intraday input instead of calculating daily filters on short candles',()=>{
 const csv=['Date,Open,High,Low,Close,Volume',...Array.from({length:25},(_,i)=>'2026-01-'+String(i+1).padStart(2,'0')+'T10:30:00,10,12,9,11,100')].join('\n');
 assert.throws(()=>scanFile('QA.csv',csv),/נרות יומיים בלבד/);
});


const localizedSample={...derived('QA',false,{aboveMA150:false,atrPercent:null,relativeVolume:null,supertrendDirection:'up'}),coverage:'נרות יומיים קודמים בלבד. כיסוי נפח המסחר טרם אומת; אין להניח שזהו מחזור השוק המלא.',screen:{matches:false,reasons:['מתחת ל-MA20 או שווה לו','מחזור חסר']},patterns:[{label:'מועמד לדאבל בוטום',stage:'crossed',side:'long',movePercent:15,riskReward:2},{label:'מועמד לדאבל טופ',stage:'waiting',side:'short'}]};
localizedSample.methodology={label:'אינו עומד בכללי השיטה',checks:[...['closedDaily','marketCap','price','ma20','risingClose','volume','pattern'].map(key=>({key,passed:true,reason:''})),{key:'volume',passed:false,reason:'נדרש מחזור שוק מאוחד ומאומת מעל ממוצע 20 הימים'}],warnings:['יעד מדוד אינו תחזית; ביצוע סטופ במחיר שנקבע אינו מובטח.','מועדי דוחות, חדשות וסיכון אירוע לא נבדקו בסריקה זו.','פער פתיחה של 2% לפחות; יש לבדוק סיכון פערים לפני החלטה.']};
for(const code of Object.keys(languageNames))ui('rendered states use production translation pipeline / '+code,async()=>json({records:[localizedSample],shared:true,stale:true,completedAt:'2026-11-19T11:00:00.000Z',nextUpdateAt:'2026-11-19T14:00:00.000Z'}),async f=>{
 const catalog=code==='he'?{}:{...JSON.parse(readFileSync(new URL('../locales/'+code+'.json',import.meta.url))),...launchTranslations[code]};
 const tr=createTranslator(catalog);
 const liveText=node=>node.translate===false?node.textContent:tr(node.textContent); // mirrors the observer's translate=no boundary
 f.setLanguage(code,tr);
 const samples=f.headings.map(liveText).concat(liveText(f.rows()[0].children[0]),liveText(f.$('scanSummary')),liveText(f.$('scanStatus')));
 await f.scan();
 const row=f.rows()[0];
 assert.equal(f.$('scanShortlist').children.length,0);
 const cells=row.children.slice(0,-1).map(liveText),status=liveText(f.$('scanDiscoverStatus'));
 samples.push(...cells,status,liveText(f.$('scanSummary')));
 assert.equal(cells[2],tr('כן')+' / '+tr('לא'));
 assert.equal(cells[5],code==='he'?'עולה':tr('up'));
 assert.equal(cells[11],code==='he'?'לונג / שורט':tr('long')+' / '+tr('short'));
 assert.match(cells[0],/^QA · 2026-11-18$/);assert.match(status,/2026-11-19T11:00:00.000Z/);
 row.children.at(-1).children[1].click();
 const details=f.$('scanResearchDetails');
 const description=liveText(details.children[1]);
 samples.push(...details.children.map(liveText));
 assert.equal(details.hidden,false);assert.match(description,/2026-11-18/);
 f.filters({minPrice:10});samples.push(liveText(f.$('scanSummary')),liveText(f.$('scanStatus')),liveText(f.rows()[0].children[1]));
 if(code==='he'){assert.match(status,/ממתין לרענון/);assert.match(description,/כיסוי נפח המסחר/);}
 else {
  for(const sample of samples)assert.doesNotMatch(sample,/[\u0590-\u05ff]/,code+': '+sample);
  f.setLanguage('he',createTranslator());assert.equal(liveText(f.rows()[0].children[2]),'כן / לא');assert.match(details.children[1].textContent,/כיסוי נפח המסחר/);
 }
});

ui('numeric company size appears in each table row and research card',async()=>json({records:[{...derived('CAP',false),marketCapStatus:'available',company:{marketCapUsd:450000000000,receivedAt:'2026-11-26T12:00:00Z'},opportunities:[{side:'long',status:'watch',eligible:true,rank:60,reasons:[]}]}]}),async f=>{
 await f.scan();assert.equal(f.rows()[0].children[12].textContent,'450B');
 const card=f.$('scanShortlist').children.find(n=>n.tagName==='article');assert.ok(card.children.some(n=>/שווי שוק.*450B/.test(n.textContent)));
});

ui('discovers all 1,000 stocks, loads ten cached groups and pages the table',async q=>{
 if(!q.body)return json({enabled:true,shared:true,maxSymbols:100,symbols:Array.from({length:1000},(_,i)=>'STOCK'+i)});
 return json({shared:true,records:q.body.symbols.map(s=>derived(s,false)),completedAt:'2026-11-26T12:00:00Z',nextUpdateAt:Date.parse('2026-11-26T15:00:00Z')});
},async f=>{
 const done=new Promise((resolve,reject)=>{let ticks=0;const timer=setInterval(()=>{if(f.calls.length===11&&!f.$('scanProvider').disabled){clearInterval(timer);resolve();}else if(++ticks>2000){clearInterval(timer);reject(Error(f.status()+'; calls='+f.calls.length));}},1)});
 f.clickDoc('scanDiscover');await done;
 assert.equal(f.calls.length,11);assert.equal(f.calls.filter(q=>q.body).length,10);assert.ok(f.calls.filter(q=>q.body).every(q=>q.body.symbols.length===100));
 assert.match(f.$('scanSummary').textContent,/נבדקו 1000 מניות/);assert.equal(f.rows().length,100);
 const pager=f.$('scanRows').closest('table').previous;assert.equal(pager.hidden,false);assert.equal(pager.children[0].disabled,true);assert.match(pager.children[1].textContent,/עמוד 1 מתוך 10/);
 for(let i=0;i<9;i++)pager.children[2].click();assert.match(pager.children[1].textContent,/עמוד 10 מתוך 10/);assert.equal(pager.children[2].disabled,true);assert.match(f.rows()[0].children[0].textContent,/STOCK900/);
 await f.update();assert.equal(f.calls.length,21);assert.ok(f.calls.slice(11).every(q=>q.body.cachedOnly&&q.body.symbols.length===100));assert.equal(f.rows().length,100);
});

ui('10,000-stock discovery stops at 50 distinct full matches and refilters the entire pool',async q=>{
 if(!q.body)return json({enabled:true,shared:true,maxSymbols:100,symbols:Array.from({length:10000},(_,i)=>'STOCK'+i)});
 const start=q.body.filters.minPrice===1000?700:120;
 return json({shared:true,records:q.body.symbols.map(s=>{
  const n=Number(s.slice(5)),matches=n>=start&&n<start+100;
  return {...derived(s,matches),opportunities:[{side:'long',status:matches?'match':'watch',eligible:true,rank:matches?100:1,reasons:[]},{side:'short',status:'watch',eligible:true,rank:0,reasons:[]}]};
 }),completedAt:'2026-11-26T12:00:00Z',nextUpdateAt:Date.parse('2026-11-26T15:00:00Z')});
},async f=>{
 f.clickDoc('scanDiscover');
 for(let i=0;f.$('scanProvider').disabled&&i<100;i++)await new Promise(r=>setImmediate(r));
 assert.equal(f.$('scanProvider').disabled,false);assert.equal(f.calls.length,3);
 assert.match(f.$('scanSummary').textContent,/50 התאמות/);assert.match(f.status(),/10000 מניות.*נעצרה לאחר 50/);
 f.$('scanOnlyMatches').checked=true;f.filters({minPrice:1000});await f.update();
 const queries=f.calls.slice(3);assert.equal(queries.length,8);assert.ok(queries.every(q=>q.body.cachedOnly));
 assert.ok(queries.at(-1).body.symbols.includes('STOCK700'));assert.equal(f.rows().length,50);
 assert.ok(f.rows().every(r=>/^STOCK7/.test(r.children[0].textContent)));
 const cards=f.$('scanShortlist').children.filter(n=>n.tagName==='article');assert.equal(cards.length,50);
 assert.equal(new Set(cards.map(card=>card.children[0].textContent.split(' · ')[0])).size,50);
});
ui('network retry reuses the scan and page identifiers, then a completed fresh scan gets new ones',async(q,n)=>{if(n===1)throw Error('network interrupted');return json({records:[derived()]})},async f=>{
 await f.scan();const first=f.calls[0].body;await f.scan();assert.equal(f.calls[1].body.scanId,first.scanId);assert.equal(f.calls[1].body.requestId,first.requestId);
 await f.scan();assert.notEqual(f.calls[2].body.scanId,first.scanId);assert.notEqual(f.calls[2].body.requestId,first.requestId);
});
