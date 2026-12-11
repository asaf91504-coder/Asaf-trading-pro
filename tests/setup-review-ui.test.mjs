import {archiveCopy} from '../setup-archive-copy.mjs';
import {withinSetupWeek,SETUP_WEEK_MS} from '../setup-lifetime.mjs';
import {setupClock} from '../setup-clock.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {languageCode,languageNames} from '../interface-language.mjs';
import {launchTranslations} from '../launch-translations.mjs';
import {requestSetups,setupLoadingMessage} from '../setup-loading.mjs';
import {setupDraftPrefill,setupDraftHref} from '../setup-draft-link.mjs';
import {setupQuality} from '../setup-quality.mjs';
import {setupApprovalNotice} from '../novice-clarity-copy.mjs';
import {setupScanStatus} from '../setup-scan-status.mjs';
import {setupVisualModel,scannerVisualModel} from '../research-visuals-core.mjs';
import {visualCopy} from '../research-visuals-copy.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('setups-ui.mjs').replace(/^import .*\n/gm,'');
const candidate={id:'a'.repeat(64),symbol:'AAPL',status:'pending',pattern:'Generated',scenario:{side:'long',entry:110,stop:100,target:130}};
const rev='12345678-1234-1234-1234-123456789abc';
const next={...candidate,draft:{revision:rev,title:'Review <script>',analysis:'Author',entry:111,stop:100,target:130}};
function harness(lang='he',href='https://asafpro.com/setups',deviceNow=Date.now()){
 const elements=new Map(),events={},post=[],queue=[],timers=new Map();let elapsed=0,timerId=0;
 function node(tag){
  const attrs={},listeners={},children=[];
  return {tag,attrs,listeners,children,value:'',style:{},classList:{add(){},remove(){},contains(){return false}},
   setAttribute(k,v){attrs[k]=v},append(...n){children.push(...n)},replaceChildren(...n){children.splice(0,children.length,...n)},
   addEventListener(k,v){listeners[k]=v},focus(){this.focused=true}};
 }
 const document={documentElement:{lang},createElement:node,addEventListener:(e,fn)=>events[e]=fn,getElementById:id=>{
  if(!elements.has(id)){const n=node('element');if(id==='filter')n.value='pending';if(id==='manualForm'){
   const entries=['symbol','side','atr14','entry','stop','target','title','analysis','ownAnalysis'].map(name=>Object.assign(node('input'),{name}));
   entries.namedItem=name=>entries.find(n=>n.name===name);
   n.elements=entries;n.reset=()=>entries.forEach(x=>{x.value='';x.checked=false;});
  }elements.set(id,n);}
  return elements.get(id);
 },querySelector:()=>null};
 const fetch=async(_path,opts)=>{
  if(opts?.body)post.push(JSON.parse(opts.body));const body=queue.shift();assert.ok(body,'Unexpected network request');if(body instanceof Error)throw body;
  return {ok:true,json:async()=>!opts?.body?{serverNow:Date.now(),...body}:body};
 };
 const clock=stamp=>setupClock(stamp,()=>elapsed);
 const context=vm.createContext({document,window:{location:{href},addEventListener:(e,fn)=>events[e]=fn},fetch,AbortSignal,setupDraftPrefill,archiveCopy,withinSetupWeek,setupClock:clock,
  setTimeout:(fn,delay)=>{const id=++timerId;timers.set(id,{fn,at:elapsed+delay});return id},clearTimeout:id=>timers.delete(id),
  languageCode,requestSetups,setupLoadingMessage,setupQuality,setupApprovalNotice,setupScanStatus,setupVisualModel,scannerVisualModel,visualCopy,Date:class extends Date{static now(){return deviceNow}},Number,Promise});
 const visuals=read('research-visuals-ui.mjs').replace(/^import .*\n/gm,'').replace(/^export /gm,'');
 context.setupBreakdown=vm.runInContext('(function(){'+visuals+';return setupBreakdown})()',context);
 vm.runInContext(source,context);
 return {get:document.getElementById,document,events,post,queue,advance(ms){elapsed+=ms;for(const [id,timer] of [...timers])if(timer.at<=elapsed){timers.delete(id);timer.fn()}},all:function all(node){return [node,...node.children.flatMap(all)]}};
}
const state=(queue,published=[])=>({reviewer:true,published:published.map(item=>({approvedAt:new Date().toISOString(),...item})),queue,completedAt:'2026-11-20T12:00:00Z'});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('empty publication area explains owner approval without posting a review decision',async()=>{
 const h=harness();h.queue.push(state([candidate]));await h.events.pageshow();
 const notice=h.all(h.get('published')).find(node=>node.className==='setup-approval-notice');
 assert.match(notice.textContent,/1 רעיונות ממתינים/);assert.equal(notice.translate,false);assert.equal(h.post.length,0);
 assert.equal(h.all(h.get('published')).some(node=>node.tag==='button'),false);
});
test('owner UI keeps Save draft separate from Approve, preserves typed text as text and uses the revision',async()=>{
 const h=harness();
 h.queue.push(state([candidate]));await h.events.pageshow();
 const find=(text)=>h.all(h.get('queue')).find(node=>node.textContent===text);
 find('ערוך טיוטה').onclick();
 assert.equal(find('אשר לפרסום').disabled,true);
 const form=h.all(h.get('queue')).find(node=>node.tag==='form'),fields=h.all(form).filter(node=>node.name);
 assert.equal(fields.length,5);
 for(const input of fields)assert.equal(input.attrs.translate,'no');
 for(const input of fields.filter(node=>['entry','stop','target'].includes(node.name)))assert.equal(input.inputMode,'decimal');
 const heading=fields.find(node=>node.name==='title'),entry=fields.find(node=>node.name==='entry');
 heading.value=next.draft.title;heading.listeners.input();
 entry.value='١١١٫٠';entry.listeners.input();
 h.queue.push({status:'pending',revision:rev},state([next]));
 form.onsubmit({preventDefault(){}});await tick();
 assert.equal(h.post.length,1);assert.equal(h.post[0].action,'save-draft');assert.equal(h.post[0].decision,undefined);
 assert.equal(h.post[0].edits.entry,111);
 assert.equal(find(next.draft.title).attrs.translate,'no');
 assert.equal(find('הרמות המקוריות מהסורק').tag,'summary');
 h.queue.push({status:'approved'},state([],[{...candidate,...next.draft,scenario:{...candidate.scenario,entry:111},edited:true}]));
 await find('אשר לפרסום').onclick();
 assert.deepEqual(h.post[1],{id:candidate.id,decision:'approved',revision:rev});
});
test('regular viewers cannot see the owner editor; labels and narrow mobile styling exist',async()=>{
 const h=harness();h.queue.push({...state([],[candidate]),reviewer:false});await h.events.pageshow();
 assert.equal(h.get('review').hidden,true);
 assert.equal(h.all(h.get('published')).some(node=>node.tag==='button'||node.tag==='form'),false);
 for(const locale of Object.keys(languageNames).filter(code=>code!=='he')){
  const strings=launchTranslations[locale];
  for(const key of ['ערוך טיוטה','שמור טיוטה','יעד יציאה','ניתוח (לא חובה)','הרמות המקוריות מהסורק','הטיוטה נשמרה. היא לא תפורסם עד שתאשר.'])assert.ok(strings[key],locale+' '+key);
 }
 const css=read('setups.css');
 assert.match(css,/@media\(max-width:540px\)\{\.setup-editor-levels\{grid-template-columns:1fr\}/);
 assert.match(css,/\.setup-editor input,\.setup-editor textarea\{[^}]*min-height:44px[^}]*font-size:max\(16px,1em\)/);
});

test('all setup card levels use up to two locale decimals without rounding the editor',async()=>{
 for(const [lang,decimal] of [['en','.'],['de',',']]){
  const h=harness(lang);
  const levels={side:'long',entry:110.12547,stop:100.23567,target:130.76543};
  const item={...candidate,scenario:levels};
  const whole={...item,scenario:{...levels,stop:100}};
  const tiny={...item,scenario:{...levels,stop:0.001}};
  h.queue.push(state([item],[item,whole,tiny]));
  await h.events.pageshow();
  const values=h.all(h.get('published')).filter(n=>n.className==='levels').flatMap(list=>h.all(list).filter(n=>n.tag==='dd').map(n=>n.textContent));
  assert.deepEqual(values.slice(0,3),['110'+decimal+'13','100'+decimal+'24','130'+decimal+'77']);
  assert.equal(values[4],'100');
  assert.equal(values[7],'<0'+decimal+'01');
  h.all(h.get('queue')).find(n=>n.textContent==='ערוך טיוטה').onclick();
  for(const [key,price] of Object.entries(levels).filter(([key])=>key!=='side'))assert.equal(h.all(h.get('queue')).find(n=>n.name===key).value,String(price));
  assert.equal(item.scenario.stop,100.23567);
 }
});

test('exact 2 ATR stop updates automatically on an edit to the entry',async()=>{
 for(const [side,stop,target] of [['long',102,130],['short',118,90]]){
  const h=harness(),item={...candidate,atr14:4,scenario:{side,entry:110,stop,target}};
  h.queue.push(state([item])); await h.events.pageshow();
  h.all(h.get('queue')).find(n=>n.textContent==='ערוך טיוטה').onclick();
  const form=h.all(h.get('queue')).find(n=>n.tag==='form');
  const fields=h.all(form),entry=fields.find(n=>n.name==='entry'),stopField=fields.find(n=>n.name==='stop');
  assert.equal(stopField.readOnly,true);
  entry.value='111';entry.listeners.input();
  assert.equal(stopField.value,String(stop+1));
  h.queue.push({status:'pending',revision:rev},state([item]));
  form.onsubmit({preventDefault(){}});await tick();
  assert.equal(h.post[0].edits.stop,stop+1);
  assert.equal(h.post[0].edits.entry,111);
 }
});

test('manual authoring is owner-only and submits just a new private draft even with unavailable scanner',async()=>{
 const manual={...candidate,manual:true,draft:{revision:rev,analysis:'A thesis'},atr14:3.5};
 const h=harness();
 h.queue.push({reviewer:true,published:[],queue:[],stale:true});await h.events.pageshow();
 assert.equal(h.get('manualSetup').hidden,true);
 h.queue.push({reviewer:true,canAuthor:true,published:[],queue:[],manualQueue:[],stale:true});await h.events.pageshow();
 assert.equal(h.get('manualSetup').hidden,false);
 const form=h.get('manualForm');
 const field=name=>form.elements.namedItem(name);
 for(const [key,value] of Object.entries({symbol:'MSFT',side:'long',atr14:'120',entry:'126',stop:'123.456789',target:'140',title:'Title',analysis:'A thesis'}))field(key).value=value;
 field('ownAnalysis').checked=true;form.listeners.input?.();form.listeners.change?.();
 assert.equal(field('stop').value,'123.456789');
 h.queue.push({status:'pending',revision:rev},{reviewer:true,canAuthor:true,published:[],queue:[],manualQueue:[manual],stale:true});
 form.onsubmit({preventDefault(){}});await tick();
 assert.deepEqual(h.post[0],{action:'create-manual-draft',idea:{symbol:'MSFT',side:'long',atr14:120,entry:126,stop:123.456789,target:140,title:'Title',analysis:'A thesis',ownAnalysis:true}});
 const buttons=h.all(h.get('queue'));
 assert.equal(buttons.find(n=>n.textContent==='אשר לפרסום').disabled,false);
 assert.equal(buttons.find(n=>n.textContent==='הרמות המקוריות מהסורק'),undefined);
 for(const locale of Object.keys(languageNames).filter(code=>code!=='he'))assert.ok(launchTranslations[locale]['הוספת סטאפ ידני']);
});

test('manual draft editor allows all fields and keeps the typed stop independent of entry and ATR',async()=>{
 const manual={...candidate,manual:true,atr14:3.5,draft:{revision:rev,analysis:'A thesis'}};
 const h=harness(),state={reviewer:true,canAuthor:true,published:[],queue:[],manualQueue:[manual],stale:true};
 h.queue.push(state);await h.events.pageshow();
 h.all(h.get('queue')).find(n=>n.textContent==='ערוך טיוטה').onclick();
 const form=h.all(h.get('queue')).find(n=>n.tag==='form'),fields=h.all(form);
 const field=name=>fields.find(n=>n.name===name);
 assert.equal(field('atr14').value,'3.5');assert.equal(field('symbol').value,'AAPL');assert.equal(field('side').value,'long');
 assert.notEqual(field('stop').readOnly,true);
 for(const [key,value] of Object.entries({stop:'۱۳۰٫۱۲۳۴۵۶',symbol:'NVDA',side:'short',atr14:'120',entry:'126',target:'110',title:'Manual title',analysis:'Manual analysis'})){
  field(key).value=value;field(key).listeners.input();
 }
 assert.equal(field('stop').value,'۱۳۰٫۱۲۳۴۵۶');
 h.queue.push({status:'pending',revision:rev},state);form.onsubmit({preventDefault(){}});await tick();
 assert.deepEqual(h.post[0],{action:'edit-manual-draft',id:manual.id,revision:rev,edits:{symbol:'NVDA',side:'short',atr14:120,entry:126,stop:130.123456,target:110,title:'Manual title',analysis:'Manual analysis'}});
 const html=read('setups.html'),stopTag=html.match(/<input name="stop"[^>]*>/)[0];
 assert.doesNotMatch(stopTag,/readonly/);assert.match(stopTag,/inputmode="decimal"/);assert.match(stopTag,/required/);
});


test('failed refresh keeps unexpired published cards, removes expired cards and re-enables controls',async()=>{
 const h=harness(),valid={...candidate,approvedAt:new Date().toISOString()},expired={...candidate,symbol:'OLD',approvedAt:new Date(Date.now()-SETUP_WEEK_MS-1).toISOString()};
 h.queue.push({reviewer:false,published:[valid,expired]});await h.events.pageshow();
 h.queue.push(new TypeError('Connection lost'));await h.get('refresh').onclick();
 assert.equal(h.get('refresh').disabled,false);assert.equal(h.get('filter').disabled,false);assert.match(h.get('status').textContent,/תוצאות קודמות/);
 assert.ok(h.all(h.get('published')).some(n=>n.textContent==='AAPL'));assert.equal(h.all(h.get('published')).some(n=>n.textContent==='OLD'),false);
 h.queue.push({reviewer:false,published:[]});await h.get('refresh').onclick();assert.ok(h.all(h.get('published')).some(n=>n.textContent==='עדיין אין סטאפים מאושרים להצגה.'));
});

test('only verified owners can prefill a stock draft and opening the link never writes a setup',async()=>{
 const path=setupDraftHref(' nasdaq:aapl ',true);
 assert.equal(path,'/setups?draftSymbol=NASDAQ%3AAAPL#manualSetup');
 assert.equal(setupDraftHref('ZZZZ',true),'/setups?draftSymbol=ZZZZ#manualSetup');
 for(const value of ['AAPL&x=bad','<script>','COINLORE:BTC','NYSE:A:B',''])assert.equal(setupDraftHref(value,true),null);
 assert.equal(setupDraftHref('AAPL',false),null);
 const owner=harness('he','https://asafpro.com'+path),viewer=harness('he','https://asafpro.com'+path),reviewer=harness('he','https://asafpro.com'+path);
 const data={...state([]),canAuthor:true,manualQueue:[]};
 for(const [h,reply,value] of [[owner,data,'NASDAQ:AAPL'],[viewer,{published:[]},''],[reviewer,state([]),'']]){
  h.queue.push(reply);await h.events.pageshow();
  assert.equal(h.get('manualForm').elements.namedItem('symbol').value,value);
  assert.equal(h.post.length,0);
 }
 owner.get('manualForm').elements.namedItem('symbol').value='NVDA';
 owner.queue.push(data);await owner.events.pageshow();
 assert.equal(owner.get('manualForm').elements.namedItem('symbol').value,'NVDA');
});

test('archive is hidden for other accounts and shows only the selected outcome to the owner',async()=>{
 const h=harness(),items=[{...candidate,approvedAt:'2026-11-01',outcome:{status:'success',reason:'target'}},{...candidate,symbol:'MSFT',outcome:{status:'open',reason:'unverified'}}];
 h.queue.push({reviewer:true,canAuthor:false,published:[],archive:items});await h.events.pageshow();
 assert.equal(h.get('setupArchive').hidden,true);assert.deepEqual(h.get('setupArchiveCards').children,[]);
 h.queue.push({reviewer:true,canAuthor:true,published:[],archive:items});await h.events.pageshow();
 assert.equal(h.get('setupArchive').hidden,false);
 let cards=h.all(h.get('setupArchiveCards'));assert.ok(cards.some(n=>n.textContent==='הצליח'));assert.ok(cards.some(n=>n.textContent==='אין נתונים מאומתים מספיק לקביעה.'));
 const filter=h.get('setupArchiveFilter');filter.value='open';filter.onchange();
 cards=h.all(h.get('setupArchiveCards'));assert.ok(cards.some(n=>n.textContent==='MSFT'));assert.ok(!cards.some(n=>n.textContent==='AAPL'));
 h.queue.push(new TypeError('offline'));await h.get('refresh').onclick();
 assert.ok(!h.all(h.get('setupArchiveCards')).some(n=>n.textContent==='MSFT'));
});

test('an open public tab removes approvals at the server deadline despite a wrong device clock',async()=>{
 const at=Date.parse('2026-12-01T12:00:00Z'),boundary=at+SETUP_WEEK_MS;
 for(const skew of [-400,400]){
  const h=harness('he','https://asafpro.com/setups',boundary+skew*86400000);
  h.queue.push({reviewer:false,serverNow:boundary-50,published:[{...candidate,approvedAt:new Date(at).toISOString()}]});
  await h.events.pageshow();
  const visible=()=>h.all(h.get('published')).some(n=>n.textContent==='AAPL');
  assert.equal(visible(),true);
  h.advance(49);assert.equal(visible(),true);
  h.advance(1);assert.equal(visible(),false);
  assert.equal(h.post.length,0);
 }
});

test('owner expiry removes the public card and reloads the private archive without setting a result',async()=>{
 const at=Date.parse('2026-12-01T12:00:00Z'),boundary=at+SETUP_WEEK_MS;
 const h=harness(),item={...candidate,approvedAt:new Date(at).toISOString()};
 h.queue.push({reviewer:true,canAuthor:true,serverNow:boundary-1,published:[item],archive:[]});
 await h.events.pageshow();
 h.queue.push({reviewer:true,canAuthor:true,serverNow:boundary,published:[],archive:[{...item,outcome:{status:'open',reason:'unverified'}}]});
 h.advance(1);await tick();
 assert.equal(h.all(h.get('published')).some(n=>n.textContent==='AAPL'),false);
 assert.equal(h.all(h.get('setupArchiveCards')).some(n=>n.textContent==='AAPL'),true);
 assert.equal(h.all(h.get('setupArchiveCards')).some(n=>n.textContent==='אין נתונים מאומתים מספיק לקביעה.'),true);
 assert.equal(h.post.length,0);
});

test('failed refresh uses elapsed server time and waking a visible tab rechecks the server',async()=>{
 const boundary=Date.parse('2026-12-08T12:00:00Z'),at=boundary-SETUP_WEEK_MS;
 const h=harness('he','https://asafpro.com/setups',0),item={...candidate,approvedAt:new Date(at).toISOString()};
 h.queue.push({reviewer:false,serverNow:boundary-100,published:[item]});await h.events.pageshow();
 h.advance(99);h.queue.push(new TypeError('offline'));await h.get('refresh').onclick();
 assert.equal(h.all(h.get('published')).some(n=>n.textContent==='AAPL'),true);
 h.advance(1);
 assert.equal(h.all(h.get('published')).some(n=>n.textContent==='AAPL'),false);
 h.queue.push({reviewer:false,serverNow:boundary,published:[]});h.document.visibilityState='visible';
 h.events.visibilitychange();await tick();assert.equal(h.queue.length,0);
 assert.equal(h.post.length,0);
});

test('a response without a valid server timestamp cannot extend publication using the phone clock',async()=>{
 const h=harness();h.queue.push({reviewer:false,serverNow:null,published:[{...candidate,approvedAt:new Date().toISOString()}]});
 await h.events.pageshow();
 assert.equal(h.all(h.get('published')).some(n=>n.textContent==='AAPL'),false);
});
