import test from 'node:test';
import assert from 'node:assert/strict';
import {currentUSMarketIntent as broad,yesterdayUSMarketIntent as past} from './chat-market-intent.mjs';
for(const q of ['מה היה בשוק אתמול','מה קרה אתמול בשוק?','איך נסגר השוק אתמול','סיכום המסחר של אתמול','What happened in the US market yesterday?']){
 test(q,()=>{assert.ok(broad(q));assert.ok(past(q))});
}
for(const q of ['מה היה בשוק אתמול עם SPY','מה קרה אתמול בשוק הישראלי','מה היה בשוק הקריפטו אתמול','תציג גרף של NVDA אתמול','מה קרה ל-TSLA אתמול']){
 test(q,()=>{assert.ok(!broad(q));assert.ok(!past(q))});
}
test('today',()=>{assert.ok(broad('מה קורה בשוק היום'));assert.ok(!past('מה קורה בשוק היום'))});
import {publicMarketFreshIntent,resolvePublicResearchQuestion,shouldResearchUnclearAnswer} from './chat-public-research-intent.mjs';
import {previousIsraelDate,hostedAnswer} from './server/owner-web-pilot.mjs';
import {unsupportedChatRequest} from './server/chat-scope.mjs';
test('standalone public search, no chart history',()=>{
 const q='מה היה בשוק אתמול';
 assert.equal(unsupportedChatRequest(q),false);
 assert.equal(resolvePublicResearchQuestion(q,[{role:'user',content:'SPY'}]),q);
 assert.equal(publicMarketFreshIntent(q),true);
});
test('Israel calendar, midnight and DST',()=>{
 assert.equal(previousIsraelDate(Date.parse('2026-12-31T08:12Z')),'2026-12-30');
 assert.equal(previousIsraelDate(Date.parse('2026-12-31T22:01Z')),'2026-12-31');
 assert.equal(previousIsraelDate(Date.parse('2026-06-01T21:01Z')),'2026-06-01');
});
for(const answer of ['אין לי נתוני שוק מאומתים לאתמול','הנתונים אינם זמינים','לא נמצאו מקורות','I cannot retrieve those filings']){
 test(answer,()=>assert.ok(shouldResearchUnclearAnswer(answer)));
}
test('avoid guessing and unnecessary searches',()=>{
 assert.equal(shouldResearchUnclearAnswer('תשואות עתידיות אינן מובטחות'),false);
 assert.equal(hostedAnswer({status:'completed',output:[]}),null);
 assert.equal(resolvePublicResearchQuestion('מה היה בשוק אתמול secret=abc'),null);
});
