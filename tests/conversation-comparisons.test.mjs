import assert from 'node:assert/strict';
import test from 'node:test';
import {questionAssetResolution as resolve} from '../chat-asset-intent.mjs';
const first='השווה בין META לבין NVDA מבחינת סיכון ואפסייד';
const history=[{role:'user',content:first},{role:'assistant',content:'TSLA'}];
const ask=(q,h=history)=>resolve(q,{compare:true,history:h});
test('Explicit comparison opt-in with real assets, Hebrew names and weekly support',()=>{
 assert.equal(resolve(first).status,'ambiguous');
 assert.deepEqual(ask(first).symbols,['NASDAQ:META','NASDAQ:NVDA']);
 assert.deepEqual(ask('איפה התמיכה של AAPL ושל META בגרף השבועי?').symbols,['NASDAQ:AAPL','NASDAQ:META']);
 assert.deepEqual(ask('תשווה בין מטא לטסלה').symbols,['NASDAQ:META','NASDAQ:TSLA']);
 assert.equal(ask('Compare META vs AAPL vs NVDA').symbols.length,3);
});
test('Conversation context distinguishes groups, single assets and unrelated turns',()=>{
 const follow='ומי מהן פחות מסוכנת?';
 assert.deepEqual(ask(follow).symbols,ask(first).symbols);
 assert.deepEqual(ask('ובשבועי?',history.concat({role:'user',content:follow})).symbols,ask(first).symbols);
 assert.equal(ask('ומה הסטופ שלה?').status,'ambiguous');
 assert.equal(ask('AAPL').symbol,'NASDAQ:AAPL');
 assert.ok(!ask(follow,history.concat({role:'user',content:'AAPL'})).symbols);
 assert.ok(!ask(follow,[]).symbols);
 assert.ok(!ask('מה זה ATR?').symbols);
});
test('Comparison never mixes restricted providers or arbitrary raw symbols',()=>{
 for(const q of ['META מול BTC','META מול ETH','META מול NVDA מול MSFT מול AAPL','צייר תמיכה של META ושל AAPL','META מול ZZZZZZZZ'])assert.ok(!ask(q).symbols,q);
});
