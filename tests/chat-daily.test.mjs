import test from 'node:test';
import assert from 'node:assert/strict';
import {observe,stage,replay} from '../server/chat-timing.mjs';
import {threshold,crossings,crossingAnswer} from '../server/chat-crossing.mjs';

const bars=(...prices)=>prices.map((close,i)=>({close,date:'2026-01-0'+(i+1)}));
test('daily crossings, recovery and incomplete history',()=>{
 assert.equal(threshold('מתי הנאסד״ק ירד ב־20% מהשיא?'),20);
 assert.equal(threshold('מתי ירד 20% מהשיא בשנת 2024?'),null);
 const first=crossings(bars(100,82,79,78),20);
 assert.equal(first.count,1);
 assert.equal(first.last.date,'2026-01-03');
 const second=crossings(bars(100,79,85,78),20);
 assert.equal(second.count,2);
 assert.equal(second.last.date,'2026-01-04');
 assert.equal(crossings(bars(90,100,80),20).count,1);
 assert.match(crossingAnswer('MU',bars(100,90),20,'he'),/לא נמצאה בטווח שנבדק/);
 assert.equal(crossings(bars(100,null,80),20),null);
 assert.equal(crossings(bars(100,80).reverse(),20),null);
});
for(const [status,outcome] of [[200,'ok'],[428,'approval_required'],[429,'limited'],[504,'timeout'],[502,'failed'],[200,'replay'],[200,'searched'],[200,'calculated']]){
 test(outcome,async()=>{
  const logs=[];
  const start=performance.now();
  await observe(new Request('https://example.org'),async()=>{
   if(outcome==='replay')replay();
   const result=Response.json({answer:'PRIVATE',answerMode:outcome==='calculated'?outcome:null,webSearch:outcome==='searched'?{status:'available'}:null},{status});
   if(status===428||outcome==='replay')return result;
   return stage('search',async()=>{await new Promise(r=>setTimeout(r,15));return result});
  },line=>logs.push(line));
  assert.equal(logs.length,1);
  assert.ok(!logs[0].includes('PRIVATE'));
  const record=JSON.parse(logs[0]);
  assert.equal(record.outcome,outcome);
  assert.ok(Math.abs(record.ms-(performance.now()-start))<50);
  if(status===428||outcome==='replay')assert.equal(record.stages.length,0);
  else {
   assert.equal(record.stages[0].status,status>=400?'failed':'ok');
   assert.ok(Math.abs(record.stages[0].ms-15)<50);
  }
 });
}
