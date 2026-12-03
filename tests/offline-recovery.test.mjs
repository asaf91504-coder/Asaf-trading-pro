import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const page=readFileSync(new URL('../offline.html',import.meta.url),'utf8');
const source=page.match(/<script>([\s\S]*?)<\/script>/)[1];
const app='<html><title>ASAF Trading Pro</title><main>Live app</main></html>';
const response=(body=app,status=200,type='text/html')=>new Response(body,{status,headers:{'content-type':type}});
const tick=async()=>{for(let i=0;i<4;i++)await new Promise(resolve=>setImmediate(resolve))};
function fixture({url='https://app.test/?tab=chat&symbol=NASDAQ%3AAAPL#chat',online=true,hidden=false,fetcher=async()=>response(),stamp=null,blockedStorage=false}={}){
 const elements=Object.fromEntries(['retry','connectionTitle','connectionStatus'].map(id=>[id,{textContent:'',disabled:false,events:{},addEventListener(name,callback){this.events[name]=callback}}]));
 const handlers={},events={},requests=[],navigations=[],timers=new Map();let sequence=0;
 const store=new Map(stamp===null?[]:[['asaf:reconnect:last-navigation',String(stamp)]]);
 const document={visibilityState:hidden?'hidden':'visible',getElementById:id=>elements[id],addEventListener(name,callback){events[name]=callback}};
 const navigator={onLine:online};
 const context={document,navigator,window:{addEventListener(name,callback){handlers[name]=callback}},location:{href:url,replace:to=>navigations.push(to)},sessionStorage:{getItem(key){if(blockedStorage)throw Error('blocked');return store.get(key)||null},setItem(key,value){if(blockedStorage)throw Error('blocked');store.set(key,value)}},URL,AbortController,Date,
  setTimeout(callback,delay){const id=++sequence;timers.set(id,{callback,delay});return id},clearTimeout:id=>timers.delete(id),
  fetch:async(target,options)=>{requests.push({target,options});return fetcher(target,options)}};
 vm.runInNewContext(source,context);
 return {elements,document,navigator,handlers,events,requests,navigations,timers,store,
  async runTimer(delay){const entry=[...timers].find(([,timer])=>timer.delay===delay);assert.ok(entry,'timer '+delay);timers.delete(entry[0]);entry[1].callback();await tick()}};
}

test('recovery is self-contained and probes the real public document without cache or paid requests',async()=>{
 const f=fixture();await tick();assert.deepEqual(f.navigations,['https://app.test/?tab=chat&symbol=NASDAQ%3AAAPL#chat']);
 assert.equal(f.requests.length,1);const {target,options}=f.requests[0];assert.equal(target,f.navigations[0]);assert.equal(options.cache,'no-store');assert.equal(options.credentials,'same-origin');assert.equal(options.redirect,'error');assert.equal(options.mode,'same-origin');assert.equal(options.method,undefined);assert.equal(options.signal.aborted,false);assert.equal(f.timers.size,0);
});
test('Wi-Fi / online status alone never establishes availability or falsely reports no Internet',async()=>{
 const f=fixture({fetcher:async()=>{throw new TypeError('Failed to fetch')}});await tick();assert.equal(f.navigations.length,0);assert.match(f.elements.connectionTitle.textContent,/לא ניתן לטעון/);assert.doesNotMatch(f.elements.connectionTitle.textContent,/אין כרגע חיבור/);assert.equal(f.elements.retry.disabled,false);assert.equal(f.timers.size,1);
});
test('network restoration recovers without requiring an online event',async()=>{
 let available=false;const f=fixture({fetcher:async()=>{if(!available)throw Error('network');return response()}});await tick();available=true;await f.runTimer(5000);assert.equal(f.navigations.length,1);assert.equal(f.requests.length,2);
});
for(const [label,make] of [['HTTP 503',()=>response(app,503)],['HTML gateway with status 200',()=>response('<html>Gateway unavailable</html>')],['JSON health response',()=>response('{"status":"ok"}',200,'application/json')],['cached offline document',()=>response(page)]]){
 test(label+' cannot trigger a navigation/reload loop',async()=>{const f=fixture({fetcher:async()=>make()});await tick();assert.equal(f.navigations.length,0);assert.equal(f.elements.retry.disabled,false);assert.equal(f.timers.size,1)});
}
test('a stale offline browser flag does not block an actual successful connection',async()=>{
 const f=fixture({online:false});await tick();assert.equal(f.navigations.length,1);
});
test('manual retry and online / pageshow events share one in-flight probe',async()=>{
 let resolve;const f=fixture({fetcher:()=>new Promise(done=>resolve=done)});f.elements.retry.events.click();f.handlers.online();f.handlers.pageshow();assert.equal(f.requests.length,1);resolve(response());await tick();assert.equal(f.navigations.length,1);
});
test('hung probe times out, releases retry button, and can recover on the next attempt',async()=>{
 let available=false;const f=fixture({fetcher:async(_target,{signal})=>available?response():new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted'))))});
 await f.runTimer(12000);assert.equal(f.requests[0].options.signal.aborted,true);assert.equal(f.elements.retry.disabled,false);assert.equal(f.navigations.length,0);available=true;f.elements.retry.events.click();await tick();assert.equal(f.navigations.length,1);
});
test('backgrounded iPhone app pauses polling and checks when made visible again',async()=>{
 const f=fixture({hidden:true});await tick();assert.equal(f.requests.length,0);assert.equal(f.timers.size,0);f.document.visibilityState='visible';f.events.visibilitychange();await tick();assert.equal(f.navigations.length,1);
 const g=fixture({fetcher:async()=>{throw Error('network')}});await tick();g.document.visibilityState='hidden';g.events.visibilitychange();assert.equal(g.timers.size,0);
});
test('repeated failures back off to at most one public check every 30 seconds',async()=>{
 const f=fixture({fetcher:async()=>{throw Error('network')}});await tick();for(const delay of [5000,10000,20000,30000,30000])await f.runTimer(delay);assert.equal(f.requests.length,6);assert.equal(f.navigations.length,0);
});
test('a direct visit to the offline document recovers to chat instead of reloading offline.html',async()=>{
 const f=fixture({url:'https://app.test/offline.html'});await tick();assert.deepEqual(f.navigations,['https://app.test/?tab=chat']);
});
test('successful probe after a failed navigation respects cooldown while explicit retry still works',async()=>{
 const stamp=Date.now(),f=fixture({stamp});await tick();assert.equal(f.navigations.length,0);assert.equal(f.store.get('asaf:reconnect:last-navigation'),String(stamp));f.elements.retry.events.click();await tick();assert.equal(f.navigations.length,1);
});
test('blocked browser storage cannot cause automatic reload loops; explicit recovery still works',async()=>{
 const f=fixture({blockedStorage:true});await tick();assert.equal(f.navigations.length,0);assert.match(f.elements.connectionStatus.textContent,/נסה שוב/);f.elements.retry.events.click();await tick();assert.equal(f.navigations.length,1);
});
test('unknown parameters and authentication callback data are never probed or replayed',async()=>{
 for(const query of ['code=secret&state=secret','token=secret','error=denied']){const f=fixture({url:'https://app.test/?'+query});await tick();assert.equal(f.requests.length,0);assert.equal(f.navigations.length,0)}
});
