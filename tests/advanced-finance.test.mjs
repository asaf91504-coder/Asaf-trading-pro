import test from 'node:test';
import assert from 'node:assert/strict';
import {financeSolution,balancedATR} from '../server/checked-finance.mjs';
import {financeExercise} from '../finance-exercise.mjs';
import {questionAssetResolution,stockDiscoveryIntent} from '../chat-asset-intent.mjs';
import {rawMarketExportRequest} from '../server/venture-policy.mjs';
import {publicMarketFreshIntent} from '../chat-public-research-intent.mjs';
const user=content=>({role:'user',content});
test('Hedge notional, sign and percentage are computed from user data only',()=>{
 const h=[user('תיק מניות של 250 אלף עם בטא 1.24, יעד בטא 0.35, בשער 5,100 מכפיל 5')];
 const q='באותו גידור של 9 חוזים המדד מזנק 7% והתיק עצמו עולה רק 4% בלי עמלות';
 assert.match(financeSolution(q,h),/הפסד של 6,065.*-2.426%/);
 assert.match(financeSolution(q.replace('9 חוזים','2 חוזים'),h),/רווח של 6,430/);
 assert.equal(financeSolution(q,[]),null);
});
test('Maintenance margin, perpetuity, options are calculations without a scanner or web',()=>{
 for(const [q,re] of [
 ['לונג על 400 מניות חוב קבוע של 12,000 דרישת תחזוקה של 30% המחיר יורד ל־39 ההפקדה מקטינה את החוב',/1,080/],
 ['תזרים חופשי לפירמה בעוד שנה 105 מיליון צמיחה נצחית 5% שיעור היוון 10% חוב 400 עודפי מזומן 100 ו־90 מיליון מניות שיעור ההיוון ירד ל־5%',/למניה הוא 20.*\n.*אין שווי סופי/],
 ['אופציות אירופיות ללא דיבידנד מחיר המניה 100 מימוש 105 בעוד שנה ריבית שנתית אפקטיבית 5% קול 8 ופוט 10 ללא עלויות',/תקבול תיאורטי של 2 /]
 ]){
  assert.ok(financeExercise(q));assert.equal(stockDiscoveryIntent(q),null);assert.equal(publicMarketFreshIntent(q),false);assert.match(financeSolution(q),re);
 }
 const q='באותו מרווח לפני הפקיעה מחיר זה שקניתי הוא 9.2 וזה שמכרתי הוא 2.8.';
 assert.match(financeSolution(q,[user('קניתי קול 95 בפרמיה 8 ומכרתי קול 110 בפרמיה 3 ומכפיל 100.')]),/140/);
 assert.equal(financeSolution(q,[]),null);
});
test('Replacing the second stock keeps the first even when both ordinals occur',()=>{
 const history=[user('השווה בין JPM לבין BAC'),user('ומי מהן רחוקה יותר?')];
 const q='תחליף את הבנק השני ב־GS ותשווה מול הראשון. ציין מי יצא ומי נשאר.';
 const r=questionAssetResolution(q,{history,compare:true});
 assert.deepEqual(r.symbols,['JPM','GS']);assert.equal(r.removed,'BAC');
 assert.deepEqual(questionAssetResolution('ומי מהן עדיפה?',{history:[...history,user(q)],compare:true}).symbols,r.symbols);
 assert.equal(rawMarketExportRequest(q),false);
 assert.equal(rawMarketExportRequest(q+' יצא את כל הנרות'),true);
 assert.equal(rawMarketExportRequest('יצא את מחירי המניה'),true);
});
test('Equal ATR dollars use rounded percentages, respect order and refuse mismatched sessions',()=>{
 const rows=[{symbol:'AMD',atr14:7.41,close:100},{symbol:'NVDA',atr14:6.99,close:100}];
 const q='איך לחלק 10,000 דולר שתנועת ATR תהיה שווה בדולרים?';
 for(const pair of [rows,[...rows].reverse()]){
  const s=balancedATR(q,{sameSession:true,rows:pair});
  assert.match(s,/AMD · 4,854.17 × 7.41% = 359.69/);
  assert.match(s,/NVDA · 5,145.83 × 6.99% = 359.69/);
 }
 assert.equal(balancedATR(q,{sameSession:false,rows}),null);
});
import {distanceLeaders} from '../server/checked-finance.mjs';
test('absolute distance versus proximity',()=>{
 const q='עכשיו השווה בין JPM לבין BAC. בדוק באחוזים את המרחק מהסגירה עד ההתנגדות הקרובה ואת הפער מהממוצע היומי 20. האם אותה מניה מובילה בשניהם?',c={sameSession:true,rows:[{symbol:'AAA',close:96,sma20:100,distanceToResistancePct:3},{symbol:'BBB',close:99,sma20:100,distanceToResistancePct:4}]};
 assert.match(distanceLeaders(q,c),/^לא.*BBB.*AAA/);
 c.rows[0].close=100;
 assert.match(distanceLeaders(q,c),/^כן.*BBB.*BBB/);
 c.rows[0].distanceToResistancePct=null;
 assert.equal(distanceLeaders(q,c),null);
});
test('fixed benchmark exercises with a ticker use supplied prices only',()=>{
 const q='אם GOOGL נמצאת 16.36% מתחת לממוצע השבועי, עלייה של 16.36% תחזיר אותה בדיוק אליו, נכון? הנח שהממוצע קבוע וחשב לפי 268.85 ו־321.45.';
 assert.equal(publicMarketFreshIntent(q),false);
 assert.equal(questionAssetResolution(q).exercise,true);
 assert.match(financeSolution(q),/^לא.*312.8339.*19.56%/);
 assert.match(financeSolution(q.replace('268.85 ו־321.45','100 ו־116.36')),/^כן/);
 assert.equal(financeSolution(q.replace('321.45','?')),null);
});
test('partial exits ignore the previous exercise',()=>{
 const q='תרגיל חדש. 200 מניות בלונג ב־50, סטופ מקורי 47. נמכרו 80 ב־54, אחר כך 70 ב־57 והשאר ב־49. עלויות כוללות 30 דולר. כמה הרווח נטו ביחידות הסיכון המקורי לפני עלויות וכמה אחוזים ביחס לסכום הקנייה?';
 assert.ok(financeExercise(q));
 assert.match(financeSolution(q,[user('כניסה ב־120')]),/730.*1.22R.*7.3%/);
 assert.equal(financeSolution(q.replace('80 ב','180 ב')),null);
});
test('fund cash flows with time and money weighted return need no chart control',()=>{
 const q='מנהל קרן מניות התחיל עם 100, הרוויח 25% בחצי שנה, קיבל הפקדה של 125 בדיוק באמצע השנה ומיד אחריה הפסיד 20% בחצי השני. מה השווי הסופי, התשואה משוקללת הזמן והתשואה השנתית משוקללת הכסף לפי תזרימי המשקיע?';
 assert.equal(questionAssetResolution(q).exercise,true);
 assert.equal(publicMarketFreshIntent(q),false);
 assert.equal(financeExercise('הצג גרף '+q),false);
});
