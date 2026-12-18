import test from 'node:test';
import assert from 'node:assert/strict';
import {indicatorSnapshot} from '../chart-indicators.mjs';
import {publicMarketFreshIntent,publicMarketResearchEligible} from '../chat-public-research-intent.mjs';
test('META technical phrases stay with verified candles, earnings still need research',()=>{
 for(const question of ['האם META סגרה מעל שיא 20 הימים הקודמים במחזור חריג, או שרק נגעה בו במהלך היום?', 'מה ה־ATR שלה והאם הוא חריג ביחס לחודש האחרון?', 'מה המרחק של META מ־MA200 באחוזים והאם הממוצע עצמו עולה בחודש האחרון?', 'מהו קו הצוואר של META היום?', 'מה ה־RSI של META בשני השיאים האחרונים?', 'מהו הפיבונאצ׳י של META בגל האחרון?']){
  assert.equal(publicMarketResearchEligible(question),false,question);
  assert.equal(publicMarketFreshIntent(question),false,question);
 }
 assert.equal(publicMarketFreshIntent('מה ההכנסות של מטא ברבעון האחרון?'),true);
});
test('EMA21, trend comparisons and MACD history use only available bars',()=>{
 for(const n of [0,10,21,33,50,219,220,365]){
  let b=Array.from({length:n},(_,i)=>({date:new Date(1700000000000+i*86400000).toISOString().slice(0,10),close:100+i,open:100+i,high:101+i,low:99+i,volume:null}));
  let r=indicatorSnapshot(b);
  assert.equal(r.ema21,n<21?null:100+n-11);
  assert.equal(r.recent.length,Math.min(n,4));
  if(n>=50)assert.equal(r.recent.at(-1).macdHistogram,0);
  if(n>=21){assert.equal(r.prior20Bars.obv,null);assert.equal(r.prior20Bars.ma200,n<220?null:100+n-120.5)}
 }
});
import {completedWeekSummary,suppliedPosition} from '../server/chart-question-context.mjs';
test('User entries and stops take precedence over current chart levels',()=>{
 assert.deepEqual(suppliedPosition('נכנסתי ל־META ב־500 עם סטופ 490.',26,'he','long').plan,{entry:500,stop:490,risk:10,oneR:510,twoR:520});
 assert.deepEqual(suppliedPosition('אם אני בשורט על META מ־500 והסטופ 512,',26,'he','short').plan,{entry:500,stop:512,risk:12,oneR:488,twoR:476});
 assert.equal(suppliedPosition('נכנסתי ב־550',26.585,'he','long').plan.stop,496.83);
 for(const q of ['קניתי 50 מניות','נכנסתי ב־12/12','נכנסתי ב־5%'])assert.equal(suppliedPosition(q,26,'he','long'),null);
});
test('Weekly context excludes boundary weeks and computes independent ATR',()=>{
 const bars=Array.from({length:168},(_,i)=>({date:new Date(Date.UTC(2026,0,5+i)).toISOString().slice(0,10),open:50,low:49,close:50,high:i<7||i>=161?100:51}));
 const w=completedWeekSummary(bars);
 assert.equal(w.atr14,2);
 assert.equal(w.sma20,50);
 assert.equal(completedWeekSummary(bars.slice(-100)),null);
});
import {chartPivots} from '../server/chart-question-context.mjs';
test('Partial next candle cannot confirm a hammer',()=>{
 const bars=Array.from({length:25},(_,i)=>({date:String(i),open:100,close:101,high:102,low:99}));
 bars[16].high=110;
 bars[21].high=108;
 bars[23]={date:'23',open:98,close:99,high:99.5,low:95};
 const closed=chartPivots(bars,true);
 assert.equal(closed.hammerCheck.shape,true);
 assert.equal(closed.hammerCheck.nextCloseAboveHigh,null);
 assert.equal(chartPivots(bars,false).hammerCheck.nextCloseAboveHigh,true);
 assert.equal(closed.peaks.length,2);
 assert.ok(closed.peaks.every(p=>Number.isFinite(p.rsi14)));
});
test('ATR baseline requires 20 observations and excludes the latest move',()=>{
 const bars=Array.from({length:35},(_,i)=>({date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),open:50,low:49,close:50,high:i===34?80:51}));
 assert.equal(indicatorSnapshot(bars.slice(0,34)).atr14Previous20,null);
 const snapshot=indicatorSnapshot(bars);
 assert.deepEqual(snapshot.atr14Previous20,{min:2,max:2,mean:2});
 assert.ok(snapshot.atr14>2);
});
test('A completed search with two output records still requires real citations',async()=>{
 const {hostedAnswer}=await import('../server/owner-web-pilot.mjs');
 const search={type:'web_search_call',status:'completed'};
 const part={type:'output_text',text:'Report',annotations:[{type:'url_citation',url:'https://www.sec.gov/Archives/',start_index:0,end_index:6}]};
 const result={status:'completed',output:[search,{...search},{type:'message',role:'assistant',content:[part]}]};
 assert.equal(hostedAnswer(result).answer,'Report [1]');
 part.annotations=[];
 assert.equal(hostedAnswer(result),null);
});
