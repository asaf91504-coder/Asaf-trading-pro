import test from 'node:test';
import assert from 'node:assert/strict';
import {priceResearchLevels} from '../price-research-levels.mjs';
import {executeChartActions} from '../chart-command-controller.mjs';
import {stockContext,answerStockQuestion} from '../market-chat.mjs';
import {entryStopScenario,compactEntryStopText} from '../entry-stop-scenario.mjs';
import {closedSetupAtr14,exactTwoAtrStop} from '../server/setup-atr.mjs';
import {suppliedPosition} from '../server/chart-question-context.mjs';
import {verifiedChatFallback} from '../server/chat-verified-fallback.mjs';
import {researchPrice} from '../research-price.mjs';

const meta={interval:'1day',latestBarMayBePartial:false,barPolicy:'previous-daily-sessions',provenance:'server-provider-cache'};
function sample(n=35){
 const bars=Array.from({length:n},(_,i)=>({date:new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10),open:100,high:101,low:99,close:100,volume:1500}));
 bars[15].high=110.78;bars[16].low=90.23;
 bars[21].low=97.31;bars[25].high=bars[26].high=102.47;
 return bars;
}
async function draw(bars,plan){
 let lines=[];
 await executeChartActions(plan?[{type:'tradelevels',side:plan.side}]:[{type:'levels',kind:'both'}],
  {getData:()=>({...meta,bars}),getTradeScenario:()=>plan,applyRender:items=>{lines=items[0].items}});
 return lines;
}
test('chat, chart and outage response agree to the cent, including a flat top',async()=>{
 const bars=sample(),c=stockContext('TEST',bars,meta),lines=await draw(bars);
 assert.deepEqual(c.priceLevels.support,[97.31,90.23]);
 assert.deepEqual(c.priceLevels.resistance,[102.47,110.78]);
 const fallback=verifiedChatFallback({context:{...c,...meta,lastCandleTime:c.date}});
 for(const kind of ['support','resistance']){
  assert.deepEqual(lines.filter(l=>l.kind===kind).map(l=>l.points[0].price),c.priceLevels[kind]);
  for(const reply of [fallback.answer,answerStockQuestion('תמיכה',c)])assert.ok(reply.includes(String(c.priceLevels[kind][0])));
 }
});
test('breached pivot stays retired even after price comes back',()=>{
 const b=sample();Object.assign(b[29],{close:104,high:105});
 assert.ok(!priceResearchLevels(b).resistance.includes(102.47));
});
test('only a closed second confirmation counts',()=>{
 const b=sample();b.at(-3).high=101.79;
 assert.equal(priceResearchLevels(b).resistance[0],102.47);
 assert.equal(priceResearchLevels(b,meta).resistance[0],101.79);
});
for(const [kind,close] of [['resistance',115],['support',85]])test('no invented '+kind+' after range break',async()=>{
 const b=sample();Object.assign(b.at(-1),{high:116,low:84,close});
 assert.deepEqual(priceResearchLevels(b)[kind],[]);
 assert.ok(!(await draw(b)).some(l=>l.kind===kind));
});
for(const side of ['long','short'])test('unrounded Wilder stop parity for '+side,async()=>{
 const bars=sample(),plan=entryStopScenario(bars,meta,side);
 const atr=closedSetupAtr14({...meta,bars,summary:{date:bars.at(-1).date}});
 assert.equal(plan.atr14,atr);
 assert.equal(plan.stop,exactTwoAtrStop({side,entry:plan.entry},atr).stop);
 assert.equal(suppliedPosition('my entry '+plan.entry,atr,'en',side).plan.stop,plan.stop);
 const stop=(await draw(bars,plan)).find(l=>l.label.startsWith('STOP'));
 assert.equal(stop.points[0].price,plan.stop);
 assert.ok(compactEntryStopText(plan).includes(researchPrice(plan.stop)));
 const extra={...bars.at(-1),date:'2024-03-01',high:199};
 assert.equal(entryStopScenario([...bars,extra],{...meta,latestBarMayBePartial:true},side).stop,plan.stop);
});
test('reject corrupt and insufficient input, preserve subcent quotes',()=>{
 assert.equal(priceResearchLevels(sample().slice(0,20)),null);
 assert.equal(priceResearchLevels([...sample(),null]),null);
 assert.equal(researchPrice(0.00001234),'0.00001234');
});
test('rolling histories preserve sides, anchors and parity across 250 windows',async()=>{
 const b=sample(300);let seed=132;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 for(const bar of b){
  const close=Math.round((95+10*rand())*100)/100;
  Object.assign(bar,{open:close,close,high:close+rand(),low:close-rand()});
 }
 for(let i=51;i<=300;i++){
  const bars=b.slice(0,i),levels=stockContext('TEST',bars,meta).priceLevels,lines=await draw(bars);
  for(const kind of ['support','resistance']){
   assert.deepEqual(lines.filter(l=>l.kind===kind).map(l=>l.points[0].price),levels[kind]);
   for(const price of levels[kind]){
    assert.ok(kind==='support'?price<bars.at(-1).close:price>bars.at(-1).close);
    assert.ok(bars.slice(-200,-1).some(bar=>bar[kind==='support'?'low':'high']===price));
   }
  }
 }
});
import {entryStopText,withoutScenarioText} from '../entry-stop-scenario.mjs';
test('scanner receipt uses the selected pattern and the actual candle date',()=>{
 const plan={available:true,side:'short',scannerPattern:'doubleTop',interval:'1day',asOf:'2024-01-17',entry:123.45,stop:125.45,atr14:1};
 for(const language of ['he','en']){
  const text=entryStopText(plan,language);
  assert.match(text,/2024-01-17/);
  assert.match(text,/123.45 \+ 2 × ATR14 ≈ 125.45/);
  assert.doesNotMatch(text,/NaN|0\.25|רבע/);
  assert.equal(withoutScenarioText('answer\n\n'+text,plan,language),'answer');
 }
});
test('nearby pivots share one observed price and open touches expire at close',()=>{
 const b=sample();b[30].high=102.51;
 assert.deepEqual(priceResearchLevels(b,meta).resistance,[102.47,110.78]);
 Object.assign(b.at(-1),{high:111,close:110.78});
 assert.deepEqual(priceResearchLevels(b).resistance,[110.78]);
 assert.deepEqual(priceResearchLevels(b,meta).resistance,[]);
});
