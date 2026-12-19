import test from 'node:test';
import assert from 'node:assert/strict';
import {completedWeekSummary} from '../server/chart-question-context.mjs';
test('US weekly summary includes closed Friday on Saturday, never in progress or crypto',()=>{
 const bars=Array.from({length:26},(_,i)=>({date:new Date(Date.UTC(2026,11,18)-(25-i)*604800000).toISOString().slice(0,10),open:100+i,high:101+i,low:99+i,close:100+i}));
 const sat=Date.UTC(2026,11,19),us='NASDAQ:MSFT';
 const w=completedWeekSummary(bars,us,sat);
 assert.equal(w.last.date,'2026-12-14');
 assert.equal(w.sma20,115.5);
 for(const old of [completedWeekSummary(bars,us,sat-36000000),completedWeekSummary(bars,'COINLORE:BTCUSD',sat),completedWeekSummary(bars.with(-1,{...bars.at(-1),is_partial:true}),us,sat)])assert.equal(old.last.date,'2026-12-07');
});
