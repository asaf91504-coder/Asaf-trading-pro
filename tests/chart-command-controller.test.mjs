import test from 'node:test';
import assert from 'node:assert/strict';
import {executeChartActions} from '../chart-command-controller.mjs';
import {createTranslator,languageNames} from '../interface-language.mjs';
import {launchTranslations} from '../launch-translations.mjs';
import {readFileSync} from 'node:fs';

const candles=Array.from({length:40},(_,i)=>({date:new Date(Date.UTC(2026,7,i+1)).toISOString().slice(0,10),open:100+i,high:102+i,low:98+i,close:100+i,volume:1000}));
function fixture({missing=false,fetchFailure=false,stale=false}={}){
 let symbol='AAPL',data=missing?null:{symbol,bars:candles},fetches=0;const rendered=[];
 const tools={getSymbol:()=>symbol,getData:()=>data,selectSymbol(value){symbol=value;data=null},async fetchData(){fetches++;if(fetchFailure)throw Error('אין ספק');data={symbol,bars:candles}},applyRender(actions){rendered.push(...actions)},isCurrent:()=>!stale};
 return {tools,rendered,symbol:()=>symbol,fetches:()=>fetches};
}
test('one request selects stock, fetches once and calculates real support/resistance before render',async()=>{
 const f=fixture();const result=await executeChartActions([{type:'symbol',symbol:'MSFT'},{type:'indicator',indicator:'MA20',enabled:true},{type:'levels',kind:'both'}],f.tools);
 assert.equal(f.symbol(),'MSFT');assert.equal(f.fetches(),1);assert.equal(result.changed,true);
 const items=f.rendered.find(a=>a.type==='annotations').items;assert.equal(items.length,2);assert.equal(items[0].points[0].price,117);assert.equal(items[1].points[0].price,140);
});
test('support request excludes resistance geometry',async()=>{
 const f=fixture();await executeChartActions([{type:'levels',kind:'support'}],f.tools);assert.equal(f.fetches(),0);assert.deepEqual(f.rendered[0].items.map(a=>a.kind),['support']);
});
test('unavailable provider reports no annotations while indicator preference still works',async()=>{
 const f=fixture({missing:true,fetchFailure:true});const result=await executeChartActions([{type:'symbol',symbol:'AAPL'},{type:'levels',kind:'both'},{type:'indicator',indicator:'MA150',enabled:true}],f.tools);
 assert.equal(f.fetches(),1);assert.equal(f.rendered.length,1);assert.equal(f.rendered[0].type,'indicator');assert.match(result.messages.join(' '),/אין ספק/);assert.match(result.messages.join(' '),/לא בוצע סימון/);
});
test('invalid action anywhere rejects whole plan before selecting or changing display',async()=>{
 const f=fixture();await assert.rejects(()=>executeChartActions([{type:'symbol',symbol:'MSFT'},{type:'annotations',items:[]}],f.tools));assert.equal(f.symbol(),'AAPL');assert.equal(f.rendered.length,0);assert.equal(f.fetches(),0);
});
test('multiple stock plan cannot silently execute on last stock',async()=>{
 const f=fixture();const result=await executeChartActions([{type:'symbol',symbol:'MSFT'},{type:'symbol',symbol:'NVDA'}],f.tools);assert.equal(result.changed,false);assert.equal(f.symbol(),'AAPL');assert.equal(f.fetches(),0);
});
test('cancelled/stale request cannot change chart, including after pending provider fetch',async()=>{
 const f=fixture({stale:true});await assert.rejects(()=>executeChartActions([{type:'indicator',indicator:'MA20',enabled:true}],f.tools),{name:'AbortError'});assert.equal(f.rendered.length,0);
 const controller=new AbortController(),g=fixture({missing:true});g.tools.signal=controller.signal;g.tools.fetchData=async()=>{controller.abort()};await assert.rejects(()=>executeChartActions([{type:'levels',kind:'both'}],g.tools),{name:'AbortError'});assert.equal(g.rendered.length,0);
});
test('clear AI marks does not fetch data or request manual drawing deletion',async()=>{
 const f=fixture({missing:true});await executeChartActions([{type:'clear_annotations'}],f.tools);assert.equal(f.fetches(),0);assert.deepEqual(f.rendered,[{type:'clear_annotations'}]);
});
test('clear after analysis discards pending AI marks instead of adding them again',async()=>{
 const f=fixture();await executeChartActions([{type:'levels',kind:'both'},{type:'clear_annotations'}],f.tools);assert.deepEqual(f.rendered,[{type:'clear_annotations'}]);
});

test('adding an indicator or changing style loads missing candles before rendering',async()=>{
 for(const actions of [
  [{type:'indicator',indicator:'MA50',enabled:true}],
  [{type:'style',style:'line'}],
  [{type:'indicator',indicator:'MA20',enabled:true},{type:'indicator',indicator:'MA150',enabled:true}]
 ]){
  const f=fixture({missing:true});
  f.tools.applyRender=items=>{assert.ok(f.tools.getData()?.bars.length);f.rendered.push(...items)};
  const result=await executeChartActions(actions,f.tools);
  assert.equal(f.fetches(),1);assert.equal(result.changed,true);assert.deepEqual(f.rendered,actions);
  assert.match(result.messages.join(' '),/נתוני הספק נטענו/);
 }
});
test('failed indicator fetch saves the preference but never claims a visible indicator',async()=>{
 const f=fixture({missing:true,fetchFailure:true});
 const result=await executeChartActions([{type:'indicator',indicator:'MA50',enabled:true}],f.tools);
 assert.equal(f.fetches(),1);assert.equal(f.rendered.length,1);
 assert.match(result.messages.join(' '),/אין ספק/);assert.match(result.messages.join(' '),/נשמרה העדפה להצגת MA50; אין עדיין נרות/);
 assert.doesNotMatch(result.messages.join(' '),/הופעל MA50/);
});
test('hiding an indicator does not fetch data and loaded charts are reused',async()=>{
 const missing=fixture({missing:true});await executeChartActions([{type:'indicator',indicator:'RSI14',enabled:false}],missing.tools);assert.equal(missing.fetches(),0);
 const loaded=fixture();await executeChartActions([{type:'indicator',indicator:'MA50',enabled:true}],loaded.tools);assert.equal(loaded.fetches(),0);
});

test('mixed chart tools report one final count and scope missing geometry to the requested tool',async()=>{
 const f=fixture();
 f.tools.getTradeScenario=()=>({available:true,entry:142,stop:134,target:160,asOf:candles.at(-1).date});
 const result=await executeChartActions([{type:'levels',kind:'both'},{type:'trendlines'},{type:'tradelevels',side:'long'}],f.tools);
 const message=result.messages.join('\n');
 assert.equal(f.rendered[0].items.length,5);
 assert.deepEqual([...message.matchAll(/(?:סומנו|נוספו) (\d+) סימוני/gu)].map(match=>Number(match[1])),[5]);
 assert.match(message,/לא נמצא קו מגמה שעומד בתנאי הבדיקה/);
 assert.doesNotMatch(message,/לא נמצאה גאומטריה|לא הומצאו סימונים/);
 assert.equal(message.match(/מבוסס על עד 200/gu).length,1);
 for(const language of Object.keys(languageNames).filter(language=>language!=='he')){
  const catalog={...JSON.parse(readFileSync(new URL('../locales/'+language+'.json',import.meta.url))),...launchTranslations[language]};
  assert.doesNotMatch(createTranslator(catalog)(message),/[\u0590-\u05ff]/u,language);
 }
});

test('a support-only command counts the filtered annotation and clear discards prior success receipts',async()=>{
 const support=fixture(),result=await executeChartActions([{type:'levels',kind:'support'}],support.tools);
 assert.match(result.messages.join('\n'),/סומנו 1 סימוני מחקר/);
 assert.doesNotMatch(result.messages.join('\n'),/נוספו 2/);
 const cleared=fixture();cleared.tools.getTradeScenario=()=>({available:true,entry:142,stop:134,target:160,asOf:candles.at(-1).date});
 const afterClear=await executeChartActions([{type:'tradelevels',side:'long'},{type:'clear_annotations'}],cleared.tools);
 assert.deepEqual(cleared.rendered,[{type:'clear_annotations'}]);
 assert.doesNotMatch(afterClear.messages.join('\n'),/סומנו|טריגר/);
});
