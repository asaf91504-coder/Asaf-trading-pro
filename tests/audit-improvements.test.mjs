import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {communityExamples} from '../community-examples.mjs';
import {setupQuality} from '../setup-quality.mjs';
import health from '../netlify/functions/health.mjs';
import {creditsForCost} from '../server/plans.mjs';
import {OPENAI_REQUEST_CEILING_USD} from '../server/ai-provider.mjs';

test('example conversations keep ten fictional participants out of real community records',()=>{
 for(const language of ['he','en','ar']){
  const data=communityExamples(null,language),messages=data.threads.flatMap(thread=>thread.messages);
  assert.equal(new Set(messages.map(message=>message.author)).size,10);
  assert.equal(messages.length,10);assert.equal(data.source,null);
  assert.ok(messages.every(message=>message.kind==='example'&&!('createdAt' in message)&&!('id' in message)));
 }
});
test('example context uses only an actual loaded chart receipt, never assumed live prices',()=>{
 const receipt={presentation:'server-raster',symbol:'NASDAQ:NVDA',latestBarTime:'2026-12-04',interval:'1day'};
 const data=communityExamples(receipt);
 assert.deepEqual(data.source,{symbol:receipt.symbol,date:receipt.latestBarTime,interval:'1day',provider:'Twelve Data'});
 assert.ok(data.threads[0].messages[0].text.includes(receipt.symbol));
 assert.equal(communityExamples({...receipt,presentation:'local'}).source,null);
 assert.equal(communityExamples({...receipt,symbol:'<script>'}).source,null);
 assert.ok(!('price' in data.source));
});
test('setup review calculates direction-aware reward/risk and detects a weak unpublished target',()=>{
 assert.equal(setupQuality({side:'long',entry:100,stop:95,target:110}).riskReward,2);
 assert.equal(setupQuality({side:'short',entry:100,stop:105,target:90}).riskReward,2);
 assert.ok(Math.abs(setupQuality({side:'long',entry:31.5,stop:28.5,target:31.56}).riskReward-0.02)<1e-10);
 for(const scenario of [{side:'long',entry:100,stop:100,target:110},{side:'short',entry:100,stop:95,target:90},{side:'long',entry:100,stop:95,target:99},{side:'long',entry:NaN,stop:95,target:110}])assert.equal(setupQuality(scenario).valid,false);
});
function newsHarness(){
 const source=readFileSync(new URL('../workspace-tools.mjs',import.meta.url),'utf8');
 const loader=source.slice(source.indexOf('async function loadNews('),source.indexOf('function scheduleNewsRefresh('));
 const nodes=new Map(),timers=new Map();let calls=0,nextTimer=0,fail=false;
 const get=id=>{if(!nodes.has(id))nodes.set(id,{disabled:false,textContent:'',setAttribute(){}});return nodes.get(id)};
 const context={newsBusy:false,newsEpoch:0,newsController:null,newsLastAttempt:0,newsSnapshot:null,newsTranslationTimer:null,newsLoaded:false,
  AbortController,Date,window:{asafTranslate:text=>text},document:{hidden:false,querySelector:()=>({getAttribute:()=> 'true'})},$:get,
  newsLanguage:()=> 'he',scheduleNewsRefresh(){},renderNews(){},setTimeout(fn){const id=++nextTimer;timers.set(id,fn);return id},clearTimeout(id){timers.delete(id)},
  async newsJson(){calls++;if(fail)throw Error('Network unavailable');return {enabled:true,mode:'public-rss',updatedAt:'2026-12-07T20:30:00Z',articles:[{title:'A source headline'}],translation:'pending'}}};
 vm.createContext(context);vm.runInContext(loader,context);
 return {context,get,timers,calls:()=>calls,fail:()=>{fail=true},load:()=>vm.runInContext('loadNews()',context)};
}
test('news refresh releases the controls while translation remains pending, and can be clicked again',async()=>{
 const f=newsHarness();await f.load();
 assert.equal(f.calls(),1);assert.equal(f.context.newsBusy,false);assert.equal(f.get('newsRefresh').disabled,false);
 assert.equal(f.context.newsSnapshot.articles.length,1);assert.equal(f.timers.size,1);
 await f.load();assert.equal(f.calls(),2);assert.equal(f.timers.size,1);
});
test('a failed news refresh preserves the last usable headlines and releases retry controls',async()=>{
 const f=newsHarness();await f.load();const original=f.context.newsSnapshot;f.fail();await f.load();
 assert.equal(f.context.newsSnapshot,original);assert.equal(f.context.newsBusy,false);assert.equal(f.get('newsRefresh').disabled,false);
 assert.equal(f.get('newsFeedStatus').textContent,'Network unavailable');
});
test('the pricing explanation exposes the same maximum credit charge used by OpenAI requests',async()=>{
 const before=process.env;
 try{process.env={ASAF_AI_PROVIDER:'openai',ASAF_WEEKLY_CREDITS_ENABLED:'true'};
  const data=await(await health(new Request('https://example.test/health'))).json();
  assert.equal(data.chatCreditMaximum,creditsForCost(OPENAI_REQUEST_CEILING_USD));
  process.env={ASAF_AI_PROVIDER:'openrouter',ASAF_WEEKLY_CREDITS_ENABLED:'true'};
  assert.equal((await(await health(new Request('https://example.test/health'))).json()).chatCreditMaximum,1);
 }finally{process.env=before}
});
