import test from 'node:test';
import assert from 'node:assert/strict';
import {priceResearchLevels} from '../price-research-levels.mjs';
import {analyzeChartTools} from '../chart-analysis-tools.mjs';
import {entryStopScenario} from '../entry-stop-scenario.mjs';
import {chartIndicators} from '../chart-indicators.mjs';
import {closedSetupAtr14} from '../server/setup-atr.mjs';
import {referenceLevels,referenceScenario,referenceAtr} from '../scripts/level-reference.mjs';
const meta={interval:'1day',provenance:'server-provider-cache',latestBarMayBePartial:false};
const bars=(n=40,price=100)=>Array.from({length:n},(_,i)=>({date:new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10),open:price,high:price+1,low:price-1,close:price,volume:1000}));
function compare(b,partial=false){
 const result=priceResearchLevels(b,{latestBarMayBePartial:partial}),expected=referenceLevels(b,partial);
 assert.deepEqual({support:result.support,resistance:result.resistance},expected);
 const drawings=analyzeChartTools({bars:b,kind:'supportResistance',latestBarMayBePartial:partial}).annotations;
 for(const kind of ['support','resistance']){
  assert.deepEqual(drawings.filter(a=>a.kind===kind).map(a=>a.points[0].price),expected[kind]);
  assert.equal(result.evidence[kind].length,expected[kind].length);
  for(const e of result.evidence[kind]){
   assert.ok(e.sourceDates.includes(e.anchorDate));
   for(const date of e.sourceDates)assert.equal(b.find(x=>x.date===date)[kind==='support'?'low':'high'],e.price);
   assert.ok(drawings.some(a=>a.kind===kind&&a.points[0].date===e.anchorDate&&a.points[0].price===e.price));
  }
 }
 assert.deepEqual(priceResearchLevels(structuredClone(b),{latestBarMayBePartial:partial}),result);return result;
}
function scenario(b,side='long',partial=false){
 const actual=entryStopScenario(b,{...meta,latestBarMayBePartial:partial},side),ref=referenceScenario(b,partial,side);
 assert.equal(actual.available,!!ref);
 if(ref){
  for(const key of Object.keys(ref))assert.ok(Math.abs(actual[key]-ref[key])<1e-9,key);
  assert.ok(Math.abs(Number(actual.stop.toFixed(2))-Number(ref.stop.toFixed(2)))<=0.0100001);
  const closed=partial?b.slice(0,-1):b;
  assert.ok(Math.abs(closedSetupAtr14({...meta,bars:closed,barPolicy:'previous-daily-sessions',summary:{date:closed.at(-1).date}})-ref.atr14)<1e-9);
 }
 return actual;
}
test('01 constant range: known levels, ATR and long stop',()=>{const b=bars(),r=compare(b);assert.deepEqual(r.support,[99]);assert.deepEqual(r.resistance,[101]);const p=scenario(b);assert.equal(p.atr14,2);assert.equal(p.entry,101.5);assert.equal(p.stop,97.5)});
test('02 short stop uses plus twice full-precision ATR',()=>{const p=scenario(bars(),'short');assert.equal(p.entry,98.5);assert.equal(p.stop,102.5)});
test('03 equal-price swing plateau preserves observed wick and confirmed anchor',()=>{const b=bars(55);b[10].high=b[11].high=106.25;b[12].low=b[13].low=94.75;const r=compare(b);assert.deepEqual(r.resistance,[101,106.25]);assert.deepEqual(r.support,[99,94.75]);assert.deepEqual(r.evidence.resistance[1].sourceDates,[b[10].date,b[11].date]);assert.equal(r.evidence.resistance[1].anchorDate,b[11].date)});
test('04 closure breach retires an earlier pivot even if close returns',()=>{const b=bars(60);b[10].high=104;Object.assign(b[15],{high:105,close:104.5});assert.ok(!compare(b).resistance.includes(104))});
test('05 recent unconfirmed touch cannot move the pivot anchor',()=>{const b=bars(50);b[10].high=106;b[48].high=106;assert.equal(compare(b,true).evidence.resistance.find(x=>x.price===106).anchorDate,b[10].date)});
test('06 partial last candle cannot confirm a swing or contaminate ATR/stop',()=>{const b=bars(45);b[42].high=103;b[44].high=1000;assert.equal(compare(b,true).latestBarMayBePartial,true);assert.equal(scenario(b,'long',true).stop,scenario(b.slice(0,-1)).stop)});
test('07 breakout produces no fabricated resistance',()=>{const b=bars();Object.assign(b.at(-1),{open:100,close:115,high:116});assert.deepEqual(compare(b).resistance,[])});
test('08 breakdown produces no fabricated support',()=>{const b=bars();Object.assign(b.at(-1),{open:100,close:85,low:84});assert.deepEqual(compare(b).support,[])});
test('09 gaps count in true range after 14 seed ranges of 2',()=>{const b=bars(16);Object.assign(b.at(-1),{open:110,close:110,high:111,low:109});const expected=37/14;assert.ok(Math.abs(referenceAtr(b)-expected)<1e-12);assert.ok(Math.abs(chartIndicators(b).atr14.at(-1)-expected)<1e-12)});
test('10 short history and missing/duplicate/unsorted dates cannot invent prices',()=>{assert.equal(priceResearchLevels(bars(20)),null);assert.equal(entryStopScenario(bars(20),meta).available,false);for(const mutate of [b=>b[5].date=b[4].date,b=>delete b[5].date,b=>b.reverse(),b=>b[5].low=NaN]){const b=bars();mutate(b);assert.equal(priceResearchLevels(b),null);assert.equal(entryStopScenario(b,meta).available,false)}});
test('11 incomplete historical bars cannot mix different ATR and range samples',()=>{for(const flag of [{complete:false},{is_final:false},{is_partial:true},{intraperiod:true}]){const b=bars();Object.assign(b[20],flag,{high:120});assert.equal(priceResearchLevels(b,{latestBarMayBePartial:false}),null);assert.equal(entryStopScenario(b,meta).available,false);assert.equal(closedSetupAtr14({...meta,bars:b,barPolicy:'previous-daily-sessions',summary:{date:b.at(-1).date}}),null)}});
test('12 zero ATR and flat market yield no plan or invented levels',()=>{const b=bars().map(x=>({...x,high:100,low:100}));const r=compare(b);assert.deepEqual(r.support,[]);assert.deepEqual(r.resistance,[]);assert.equal(scenario(b).available,false)});
