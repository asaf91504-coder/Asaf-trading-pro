import test from 'node:test';
import assert from 'node:assert/strict';
import {scannerVisualModel,setupVisualModel} from '../research-visuals-core.mjs';
import {researchVisualTranslations,visualCopy} from '../research-visuals-copy.mjs';

const record=(symbol,change,overrides={})=>({presentation:'derived-only',symbol,asOf:'2026-12-04',previousAsOf:'2026-12-03',metrics:{dailyChangePercent:change},screen:{matches:false},...overrides});
test('heatmap counts positive, negative, unchanged and missing independently, without coercing missing changes to zero',()=>{
 const model=scannerVisualModel([record('A',1.2),record('B',-2),record('C',0),record('D',null),record('E',NaN),record('F','1.5'),record('G',5,{previousAsOf:null}),record('H',3,{previousAsOf:'2026-12-04'}),record('I',1,{presentation:'raw'}),record('A',2,{screen:{matches:true}})]);
 assert.deepEqual(model.counts,{total:8,matches:1,up:1,down:1,flat:1,unknown:5});
 assert.equal(model.tiles[0].change,2);assert.equal(model.tiles[3].direction,'unknown');
});
test('tile limits never change the population summary or the source record used when opening a chart',()=>{
 const records=Array.from({length:80},(_,i)=>record('S'+i,i-40));
 const model=scannerVisualModel(records,{limit:12});
 assert.equal(model.tiles.length,12);assert.equal(model.counts.total,80);assert.equal(model.tiles[3].record,records[3]);
 assert.equal(scannerVisualModel(records,{limit:1000}).tiles.length,50);
 assert.deepEqual(scannerVisualModel([]).counts,{total:0,matches:0,up:0,down:0,flat:0,unknown:0});
});
test('setup breakdown preserves long and short risk direction and reports the actual ATR multiple only when available',()=>{
 for(const side of ['long','short']){
  const model=setupVisualModel({side,entry:100,stop:side==='long'?94:106,target:side==='long'?115:85},3);
  assert.equal(model.riskPercent,6);assert.equal(model.rewardPercent,15);assert.equal(model.riskReward,2.5);assert.equal(model.stopAtrMultiple,2);
  assert.equal(model.riskShare+model.rewardShare,1);
 }
 assert.equal(setupVisualModel({side:'long',entry:100,stop:110,target:115},3),null);
 assert.equal(setupVisualModel({side:'long',entry:100,stop:94,target:115}).stopAtrMultiple,null);
 assert.equal(setupVisualModel({side:'long',entry:1e-308,stop:5e-309,target:1e308}),null);
});
test('visual labels are complete in all interface languages and template counts keep their values',()=>{
 const keys=Object.keys(researchVisualTranslations.he);
 assert.equal(Object.keys(researchVisualTranslations).length,10);
 for(const [language,copy] of Object.entries(researchVisualTranslations)){
  assert.deepEqual(Object.keys(copy),keys);for(const value of Object.values(copy))assert.equal(typeof value==='string'&&value.length>0,true);
  const shown=visualCopy('shown',language,{shown:12,total:80});assert.match(shown,/12/);assert.match(shown,/80/);assert.doesNotMatch(shown,/\{/);
 }
});
