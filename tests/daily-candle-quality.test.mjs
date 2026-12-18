import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareDailyCandles,CandleQualityError} from '../candle-quality.mjs';
import {analyze,parseCSV} from '../analyzer.mjs';
import {scanBars,screenResult} from '../scanner-core.mjs';
import {stockContext} from '../market-chat.mjs';
import {marketDataContext} from '../netlify/functions/free-chat.mjs';
import {prepareChartData} from '../chart-data.mjs';
import {chartIndicators} from '../chart-indicators.mjs';
import {ventureChart} from '../server/venture-presentation.mjs';
const now=Date.parse('2026-12-18T10:00:00Z'),meta={interval:'1day',exchangeTimezone:'Asia/Jerusalem',now,barPolicy:'previous-daily-sessions',latestBarMayBePartial:false};
const bars=(count=160)=>Array.from({length:count},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),open:100+i,high:102+i,low:99+i,close:101+i,volume:1000+i}));
test('daily acceptance: invalid OHLC, missing prices, impossible dates and non-numeric values are flagged and excluded',()=>{
 const valid=bars(25),bad=[{...valid[0],date:'2026-01-01',high:1},{...valid[0],date:'2026-01-02',close:null},{...valid[0],date:'2026-01-03',open:null},{...valid[0],date:'2026-01-04',close:NaN},{...valid[0],date:'2026-02-30'},{...valid[0],date:'2026-01-05',close:'101'}];
 const before=JSON.stringify(valid),result=prepareDailyCandles([...valid,...bad],meta);
 assert.deepEqual(result.bars,valid);assert.equal(result.quality.rejectedCount,6);assert.equal(result.quality.rejected[0].reason,'invalid-ohlc-range');assert.equal(result.quality.rejected[4].reason,'invalid-date');assert.match(result.quality.notes.join(' '),/פגומים/);assert.equal(JSON.stringify(valid),before);
});
test('daily acceptance: identical duplicate counts once; conflicting versions stop all calculations',()=>{
 const input=bars(25),dedup=prepareDailyCandles([...input,...input.slice(-1)],meta);
 assert.equal(dedup.bars.length,25);assert.equal(dedup.quality.duplicateCount,1);
 assert.equal(analyze(dedup.bars).sma20,analyze(input).sma20);
 for(const conflict of [{...input.at(-1),close:input.at(-1).close-.5},{...input.at(-1),volume:9000}]){
  assert.throws(()=>prepareDailyCandles([...input,conflict],meta),error=>error instanceof CandleQualityError&&error.quality.status==='conflict'&&error.message.includes('סותרים'));
  assert.throws(()=>scanBars('TEST',[...input,conflict],meta),/סותרים/);assert.throws(()=>stockContext('TEST',[...input,conflict],meta),/סותרים/);
  assert.ok(chartIndicators([...input,conflict]).ma20.every(value=>value===null));
 }
});
test('daily acceptance: MA20 needs20 closes; MA150 is unavailable at149 and never adds a price gate',()=>{
 assert.equal(analyze(bars(19)).sma20,null);assert.match(analyze(bars(19)).indicatorAvailability.MA20.reason,/20/);
 const twenty=bars(20),manual=twenty.reduce((sum,b)=>sum+b.close,0)/20;assert.equal(analyze(twenty).sma20,manual);assert.equal(chartIndicators(twenty).ma20.at(-1),manual);
 const record=scanBars('TEST',bars(149),meta);assert.equal(record.summary.sma150,null);assert.match(record.summary.indicatorAvailability.MA150.reason,/150/);
 assert.equal(screenResult(record,{minVolume:0}).matches,true);assert.equal(analyze(bars(150)).sma150,bars(150).reduce((sum,b)=>sum+b.close,0)/150);
 assert.equal(analyze(bars(14)).atr14,null);assert.equal(analyze(bars(15)).atr14,3);
});
test('daily acceptance: open/future bars cannot affect daily MA, ATR, volume or screening',()=>{
 const input=bars(149),open={date:'2026-12-18',open:900,high:1100,low:800,close:1000,volume:1e9},partial={...open,date:'2026-12-17',is_partial:true},future={...open,date:'2026-12-19'};
 const base=scanBars('TEST',input,meta),actual=scanBars('TEST',[future,...input,open,partial],meta);
 for(const key of ['sma20','sma150','atr14','atrPercent','close','volumeRatio','aboveMA20','aboveMA150'])assert.equal(actual.summary[key],base.summary[key],key);
 assert.deepEqual(screenResult(actual),screenResult(base));assert.equal(actual.dataQuality.excludedOpenCount,2);assert.equal(actual.dataQuality.rejectedCount,1);assert.equal(actual.bars.length,149);
});
test('scanner, chat context and model indicator snapshot consume the same sorted, deduplicated closed series',()=>{
 const input=bars(40),bad={...input[0],date:'2026-01-01',high:1},open={...input.at(-1),date:'2026-12-18'};
 const dirty=[open,bad,...input.slice().reverse(),input[0]],scan=scanBars('TEST',dirty,meta),chat=stockContext('TEST',dirty,meta),model=marketDataContext('TEST',dirty,meta);
 assert.equal(scan.summary.sma20,chat.sma20);assert.equal(scan.summary.atr14,chat.atr14);assert.equal(model.sma20,chat.sma20);assert.equal(model.atr14,chat.atr14);assert.equal(model.candleCount,40);assert.equal(chat.dataQuality.rejectedCount,1);assert.equal(model.dataQuality.excludedOpenCount,1);
});
test('CSV duplicates cannot be hidden before scanner/chart validation and malformed CSV rows retain diagnostics',()=>{
 const input=bars(25),csv=rows=>'Date,Open,High,Low,Close,Volume\n'+rows.map(b=>[b.date,b.open,b.high,b.low,b.close,b.volume].join(',')).join('\n');
 assert.throws(()=>parseCSV(csv([...input,{...input[0],close:input[0].close+.5}])),/סותרים/);
 assert.throws(()=>prepareChartData(csv([...input,{...input[0],close:input[0].close+.5}]),'TEST'),/סותרים/);
 const prepared=prepareChartData(csv([...input,{...input[0],date:'2026-02-30'}]),'TEST');assert.equal(prepared.bars.length,25);assert.equal(prepared.dataQuality.rejectedCount,1);
});
test('session cutoff uses the declared exchange timezone, including the Israel/New York midnight boundary',()=>{
 const input=[{...bars(1)[0],date:'2026-12-17'}],time=Date.parse('2026-12-17T23:30:00Z');
 assert.equal(prepareDailyCandles(input,{now:time,exchangeTimezone:'Asia/Jerusalem'}).bars.length,1);
 assert.equal(prepareDailyCandles(input,{now:time,exchangeTimezone:'America/New_York',minBars:0}).bars.length,0);
 assert.throws(()=>prepareDailyCandles(input,{exchangeTimezone:'Not/AZone'}),/אזור הזמן/);
});
test('MA150 warmup is visible on a server chart and does not hide available MA20',async()=>{
 const history=bars(149),image=await ventureChart({...meta,source:'Twelve Data',symbol:'TEST',bars:history,receivedAt:new Date(now).toISOString(),latestBarTime:history.at(-1).date});
 assert.equal(image.indicatorLegend.find(x=>x.id==='MA20').available,true);assert.equal(image.indicatorLegend.find(x=>x.id==='MA150').available,false);
});

test('a current-day candle with incomplete prices cannot change a verified daily volume screen',()=>{
 const input=bars(160),verified={...meta,receivedAt:new Date(now).toISOString(),volumeBasis:{feed:'twelve-data:us-equities',session:'regular',coverage:'consolidated',basis:'test-market',adjustment:'unadjusted',verifiedFrom:'2024-01-01'}};
 const base=scanBars('TEST',input,verified),actual=scanBars('TEST',[...input,{date:'2026-12-18',close:null}],verified);
 for(const key of ['close','sma20','sma150','atr14','volumeRatio'])assert.equal(actual.summary[key],base.summary[key],key);assert.deepEqual(actual.volumeComparison,base.volumeComparison);assert.deepEqual(screenResult(actual,{risingVolume:true}),screenResult(base,{risingVolume:true}));
 assert.equal(actual.dataQuality.excludedOpenCount,1);assert.equal(actual.dataQuality.rejectedCount,0);
});
