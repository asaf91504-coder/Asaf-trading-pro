import test from 'node:test';
import assert from 'node:assert/strict';
import {PUBLIC_WEB_NEEDED,publicMarketCorrectionIntent,publicMarketResearchEligible,resolvePublicResearchQuestion,shouldResearchUnclearAnswer} from '../chat-public-research-intent.mjs';
test('the reported missing-current-data answer requires research instead of a generic explanation',()=>{
 assert.equal(publicMarketResearchEligible('מה אתה חושב על השוק'),true);
 assert.equal(shouldResearchUnclearAnswer('בלי נתוני שוק עדכניים אי אפשר לקבוע אם השוק כרגע חזק או חלש. גם יום שבו המדד עולה יכול להסתיר חולשה במסחר עצמו.'),true);
 assert.equal(shouldResearchUnclearAnswer('Without current market data, I cannot determine the market direction.'),true);
});

test('corrective follow-ups resolve one public user question without inheriting an answer or private chart context',()=>{
 const subject='What did NVDA announce in its latest earnings?';
 const history=[{role:'user',content:'my portfolio is private'},{role:'user',content:subject,chartContext:{symbol:'PRIVATE_CHART'}},{role:'assistant',content:'UNVERIFIED_MODEL_ANSWER'}];
 for(const correction of ['זה לא נכון, תבדוק שוב','אתה טועה','התשובה לא ברורה','התשובה לא טובה','זאת לא תשובה טובה זה תשובה מבלבלת ולא טובה','אין תשובה ברורה','This is wrong','That is incorrect, check again','Verify your answer','تحقق','核实','проверь']){
  assert.equal(publicMarketCorrectionIntent(correction),true,correction);
  const query=resolvePublicResearchQuestion(correction,history);
  assert.ok(query?.endsWith(subject),correction);assert.equal(publicMarketResearchEligible(query),true);
  assert.doesNotMatch(query,/PRIVATE_CHART|private|UNVERIFIED_MODEL_ANSWER/);
 }
 assert.equal(resolvePublicResearchQuestion(subject,history),subject);
 assert.match(resolvePublicResearchQuestion('תבדוק שוב',[...history,{role:'user',content:'לא נכון'},{role:'assistant',content:'second answer'}]),/NVDA/);
});

test('corrections cannot jump across a chart, private user turn or a new unrelated subject',()=>{
 const old={role:'user',content:'What is a callable bond?'};
 for(const last of ['נתח את הגרף של AAPL והצג כניסה וסטופ','my portfolio contains private holdings','Email user@example.com','tell me a joke','']){
  assert.equal(resolvePublicResearchQuestion('לא נכון, תבדוק שוב',[old,{role:'user',content:last},{role:'assistant',content:'answer'}]),null,last);
 }
 for(const question of ['לא נכון, החשבון שלי','לא נכון, תבדוק את הסטופ','Verify user@example.com','תבדוק שוב '+ 'א'.repeat(500)])assert.equal(resolvePublicResearchQuestion(question,[old]),null,question);
 assert.equal(resolvePublicResearchQuestion('לא נכון',[]),null);
 assert.equal(resolvePublicResearchQuestion('תודה',[old]),null);
});

test('common Hebrew public bond questions are eligible for research',()=>{
 for(const question of ['איך אגח callable עובד?','מה הסיכון באיגרת חוב ניתנת לפדיון?','מה ההבדל בין אגרות חוב ממשלתיות לקונצרניות?'])assert.equal(publicMarketResearchEligible(question),true,question);
});

test('resolved questions stay within the existing hosted-search budgets',()=>{
 const long='What is inflation? '+ 'a'.repeat(450),hebrew='מהי אינפלציה? '+ 'א'.repeat(470);
 for(const previous of [long,hebrew]){
  const query=resolvePublicResearchQuestion('תבדוק שוב',[{role:'user',content:previous}]);
  assert.ok(query);assert.ok(query.length<=500);assert.ok(new TextEncoder().encode(query).length<=1200);assert.equal(publicMarketResearchEligible(query),true);
 }
});

test('missing factual evidence and unusable completions request research rather than guessing',()=>{
 for(const answer of ['',PUBLIC_WEB_NEEDED,'"'+PUBLIC_WEB_NEEDED+'"','אין לי מספיק מידע מאומת לגבי הדוחות.','לא ניתן לאמת את התשובה.','אין לי גישה לאינטרנט.','I cannot verify this information.','I do not have enough information to answer.','No reliable sources are available.','Je ne peux pas vérifier ce fait.','لا أستطيع التحقق من ذلك','无法核实该信息'])assert.equal(shouldResearchUnclearAnswer(answer),true,answer);
 assert.equal(shouldResearchUnclearAnswer('Partial answer',{truncated:true}),true);
 assert.equal(shouldResearchUnclearAnswer('I cannot confirm that stocks will go up, but I cannot verify the earnings report either.'),true);
});

test('sound factual explanations and ordinary market uncertainty do not spend search allowance',()=>{
 for(const answer of ['ATR מודד תנודתיות ולא את כיוון המחיר.','אי אפשר לדעת בוודאות אם המניה תעלה.','אין הבטחה לתשואה או לביצוע במחיר הסטופ.','There is no guarantee of future returns.','I cannot predict whether stocks will rise.','I cannot confirm that stocks will go up, but a callable bond gives the issuer the right to redeem early.','I do not know future returns, but callable bonds involve reinvestment risk.','A callable bond can be redeemed early by its issuer.','יש מידע, אך התוצאה העתידית אינה ודאית.'])assert.equal(shouldResearchUnclearAnswer(answer),false,answer);
});

test('historical research stays separate from indicator questions, account details and holdings',()=>{
 const event='מתי הנאסד״ק ירד 20% מהשיא?';
 for(const privateText of ['מספר חשבון 123456','יש לי 500 מניות במחיר 32 דולר','נכנסתי עם 3000 שקל','I have 30 shares']){
  const text=event+' '+privateText;
  assert.equal(publicMarketResearchEligible(text),false,text);
  assert.equal(resolvePublicResearchQuestion('תבדוק באינטרנט',[{role:'user',content:text}]),null,text);
 }
 for(const technical of ['מתי ה-ATR ירד ב-20%?', 'When did the RSI fall 20% from its peak?', 'מתי ה־ATR של NVDA ירד ב־20% מהשיא?','מתי ה-RSI ירד מתחת ל-30?']){
  assert.equal(publicMarketResearchEligible(technical),false,technical);
 }
 for(const answer of ['אין לי כאן סדרת נתונים היסטורית מאומתת לקביעת התאריכים','בשיחה הזו אין לי כלי לחיפוש באינטרנט','אין לי כאן נתונים היסטוריים מאומתים לקבוע את התאריך']){
  assert.equal(shouldResearchUnclearAnswer(answer),true,answer);
 }
});
