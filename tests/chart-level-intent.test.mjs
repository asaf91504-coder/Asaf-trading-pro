import test from 'node:test';
import assert from 'node:assert/strict';
import {parseChartCommand} from '../chat-chart-actions.mjs';
import {requestsCustomEntryBasis} from '../chat-request-intent.mjs';
const query='נתח את AAPL בגרף יומי וסמן תמיכות, התנגדויות, כניסה וסטופ לונג. רשום מחיר סגירה, תאריך, שתי תמיכות ושתי התנגדויות אם קיימות, שיא 20 הנרות הקודמים וערך ATR14 עם 4 ספרות אחרי הנקודה.';
test('text ATR plus chart levels keeps the breakout scenario without an unsupported overlay',()=>{
 const {actions}=parseChartCommand(query,{currentSymbol:'NASDAQ:NVDA'});
 assert.ok(actions.some(x=>x.type==='tradelevels'&&x.side==='long'));
 assert.ok(actions.some(x=>x.type==='levels'));
 assert.ok(!actions.some(x=>x.indicator==='ATR14'));
 assert.equal(requestsCustomEntryBasis(query),false);
});
test('explicit overlays and user-defined closing-price entries retain their meaning',()=>{
 assert.ok(parseChartCommand('הוסף ATR14 לגרף').actions.some(x=>x.indicator==='ATR14'));
 for(const q of ['כניסה במחיר הסגירה','סטופ אם נכנס לפי מחיר השוק','entry at the close','entry based on market price'])assert.ok(requestsCustomEntryBasis(q),q);
});
import {entryStopScenario,compactEntryStopText,withoutScenarioText} from '../entry-stop-scenario.mjs';
test('a stop above last close explicitly belongs to a future entry',()=>{
 const bars=Array.from({length:32},(_,i)=>({date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),high:i===12?130:101,low:99,open:100,close:100}));
 const plan=entryStopScenario(bars,{provenance:'server-provider-cache',latestBarMayBePartial:false});
 assert.ok(plan.stop>100&&plan.stop<plan.entry);
 const card=compactEntryStopText(plan);
 assert.match(card,/אינו סטופ לפוזיציה קיימת/);
 assert.equal(card.split('\n').length,4);
 assert.equal(withoutScenarioText('A\n\n'+card,plan),'A');
});
