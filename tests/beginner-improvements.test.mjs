import test from 'node:test';
import assert from 'node:assert/strict';
import {chartReadingSummary} from '../server/chart-reading-summary.mjs';
import {chartReadingLines} from '../chart-reading-copy.mjs';
import {assetCompanyName,watchRecordMatches} from '../asset-search.mjs';
import {beginnerHelpCopy,helpCopy,beginnerImprovementTranslations} from '../beginner-help-copy.mjs';
import {createTranslator} from '../interface-language.mjs';
import {launchTranslations} from '../launch-translations.mjs';
const bars=Array.from({length:160},(_,i)=>({date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),open:100+i,close:101+i,volume:1000+i}));
const snapshot={bars,interval:'1day',barPolicy:'previous-daily-sessions',latestBarMayBePartial:false,latestBarTime:bars.at(-1).date,receivedAt:'2026-12-08T12:00:00Z',volumeBasis:{feed:'twelve-data:us-equities',session:'regular',coverage:'consolidated',basis:'qa',adjustment:'unadjusted',verifiedFrom:'2026-01-01'}};
test('watch search accepts the same company names as global search, plus ticker and local notes',()=>{
 const record={symbol:'NASDAQ:AAPL',note:'weekly research'};
 for(const query of ['אפל','Apple','aapl','Nasdaq:aapl','weekly',''])assert.equal(watchRecordMatches(record,query),true,query);
 assert.equal(watchRecordMatches(record,'Microsoft'),false);
 assert.match(assetCompanyName('AAPL'),/Apple/);assert.match(assetCompanyName('NASDAQ:AAPL'),/אפל/);
 assert.equal(watchRecordMatches({symbol:'XYZ.UNKNOWN',note:'private note'},'private'),true);
});
test('accessible descriptions derive direction and averages without returning source prices',()=>{
 const result=chartReadingSummary(snapshot);
 assert.equal(result.candleDirection,'up');assert.equal(result.ma20,'above');assert.equal(result.ma150,'above');assert.equal(result.volumeTrend,'higher');
 assert.ok(result.changePercent>0);
 assert.deepEqual(Object.keys(result).sort(),['candleDirection','changePercent','ma20','ma150','volumeTrend'].sort());
 assert.equal(chartReadingSummary({...snapshot,bars:[]}),null);
 assert.equal(chartReadingSummary({...snapshot,latestBarTime:'2000-01-01'}),null);
});
test('green candle and a negative daily change remain distinct facts',()=>{
 const history=bars.map(b=>({...b}));history.at(-1).open=200;history.at(-1).close=210;
 const result=chartReadingSummary({...snapshot,bars:history});
 assert.equal(result.candleDirection,'up');assert.ok(result.changePercent<0);
 const lines=chartReadingLines(result,'en');assert.match(lines[0][1],/above/);assert.match(lines[1][1],/-/);
});
test('incomplete sessions and unverified volume never acquire a verified daily comparison',()=>{
 for(const patch of [{latestBarMayBePartial:true},{interval:'1h'},{barPolicy:'unknown'}]){
  const result=chartReadingSummary({...snapshot,...patch});assert.equal(result.changePercent,null);assert.equal(result.volumeTrend,'unverified');
 }
 for(const volumeBasis of [undefined,{...snapshot.volumeBasis,coverage:'partial'},{...snapshot.volumeBasis,basis:''}]){
  assert.equal(chartReadingSummary({...snapshot,volumeBasis}).volumeTrend,'unverified');
 }
 const short=chartReadingSummary({...snapshot,bars:bars.slice(-10)});assert.equal(short.ma20,null);assert.equal(short.ma150,null);
});
test('all ten interfaces have complete beginner guidance and preserve interpolation values',()=>{
 const source=beginnerHelpCopy.he;
 for(const [code,copy] of Object.entries(beginnerHelpCopy)){
  assert.deepEqual(Object.keys(copy),Object.keys(source));
  for(const [key,value] of Object.entries(copy)){assert.ok(value.trim(),code+key);assert.deepEqual(value.match(/\{\w+\}/g)||[],source[key].match(/\{\w+\}/g)||[]);if(code!=='he')assert.doesNotMatch(value,/\p{Script=Hebrew}/u);}
  assert.ok(helpCopy('ratioHelp',code,{ratio:'2.5'}).includes('2.5'));
  const lines=chartReadingLines(chartReadingSummary(snapshot),code);assert.equal(lines.length,5);
  for(const volumeTrend of ['unverified',undefined,'partial']){
   const hidden=chartReadingLines({...chartReadingSummary(snapshot),volumeTrend},code);
   assert.deepEqual(hidden,lines.slice(0,4),code);
  }
  if(code!=='he')for(const [label,value] of lines)assert.doesNotMatch(label+' '+value,/\p{Script=Hebrew}/u);
 }
 for(const [code,catalog] of Object.entries(beginnerImprovementTranslations)){
  const translate=createTranslator(launchTranslations[code]);
  for(const [key,value] of Object.entries(catalog))assert.equal(translate(key),value);
 }
 assert.deepEqual(chartReadingLines(null,'he'),[]);
});
