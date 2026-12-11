import {SETUP_WEEK_MS} from '../setup-lifetime.mjs';
import {ARCHIVE_STATUS_COMMIT} from '../server/setup-outcomes.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSetupsHandler} from '../netlify/functions/setups.mjs';
import {MANUAL_COMMIT} from '../server/manual-setups.mjs';
import {fixture,seed,env as authEnv,request} from './identity-fixture.mjs';

const example={symbol:'nyse:test',side:'long',atr14:3.125,entry:100,stop:97.123456,target:118,title:'My first idea',analysis:'Owner view of the pattern',ownAnalysis:true};
function setup(){
 const f=fixture(),owner=seed(f),admin=seed(f,'admin@example.test','22345678-1234-1234-1234-123456789abd','e'.repeat(64)),
 viewer=seed(f,'viewer@example.test','32345678-1234-1234-1234-123456789abe','f'.repeat(64));
 const when=Date.now(),env={...authEnv,ASAF_CHAT_OWNER_MEMBER_ID:owner.record.id,ASAF_SETUPS_REVIEWER_MEMBER_ID:owner.record.id,
  ASAF_ADMIN_MEMBER_IDS:[owner.record.id,admin.record.id].join(',')};
 let failWrite=false;const outcomes=new Map();
 const run=async a=>{
  if(a[0]==='HMGET')return a.slice(2).map(id=>outcomes.get(a[1]+id)||null);
  if(a[1]===ARCHIVE_STATUS_COMMIT){
   const [key,sessionKey,memberKey,id,status,sessionRaw,memberRaw]=a.slice(3);
   if(f.db.get(sessionKey)!==sessionRaw||f.db.get(memberKey)!==memberRaw)return 0;
   if(status==='automatic')outcomes.delete(key+id);else outcomes.set(key+id,status);
   return 1;
  }
  if(a[1]!==MANUAL_COMMIT)return f.run(a);
  const [key,sessionKey,memberKey,old,next,sessionRaw,memberRaw]=a.slice(3);
  if(f.db.get(sessionKey)!==sessionRaw||f.db.get(memberKey)!==memberRaw||JSON.parse(sessionRaw).expires<=Date.now())return -1;
  if(failWrite||(f.db.get(key)||'')!==old)return 0;
  f.db.set(key,next);return 1;
 };
 const make=(changes={},clock=when)=>createSetupsHandler({env:{...env,...changes},run,now:()=>clock});
 const handler=make();
 return {owner,admin,viewer,env,when,make,handler,failWrite:()=>{failWrite=true}};
}
const req=(user,body)=>request('setups',body,user?.cookie||'');
const create=(idea=example)=>({action:'create-manual-draft',idea});
const decision=(id,revision,value='approved')=>({action:'decide-manual',id,revision,decision:value});

test('creation is locked to the verified owner, not just administrator or reviewer, and requires same origin',async()=>{
 const t=setup();
 for(const [user,expected] of [[null,401],[t.admin,403],[t.viewer,403]])assert.equal((await t.handler(req(user,create()))).status,expected);
 assert.equal((await t.make({ASAF_SETUPS_REVIEWER_MEMBER_ID:t.admin.record.id})(req(t.admin,create()))).status,403);
 assert.equal((await t.make({ASAF_CHAT_OWNER_MEMBER_ID:''})(req(t.owner,create()))).status,403);
 const cross=req(t.owner,create());cross.headers.set('origin','https://not-example.test');
 assert.equal((await t.handler(cross)).status,403);
 assert.equal((await t.handler(req(t.owner,create()))).status,200);
});

test('manual flow works without a scanner, keeps a private draft, versions edits, and explicitly publishes only public fields',async()=>{
 const t=setup(),created=await(await t.handler(req(t.owner,create()))).json();
 const state=await(await t.handler(req(t.owner))).json();
 assert.equal(state.canAuthor,true);assert.deepEqual(state.queue,[]);assert.deepEqual(state.published,[]);
 const [draft]=state.manualQueue;
 assert.equal(draft.symbol,'NYSE:TEST');assert.equal(draft.scenario.stop,example.stop);assert.equal(draft.atr14,example.atr14);assert.equal(draft.draft.revision,created.revision);
 assert.equal((await t.handler(req(t.viewer))).status,403);
 const edit={action:'edit-manual-draft',id:created.id,revision:created.revision,edits:{symbol:' nasdaq:msft ',side:'short',atr14:120,entry:101,stop:104.98765,target:80,title:'A changed title',analysis:'Changed rationale'}};
 const modified=await(await t.handler(req(t.owner,edit))).json();
 const [edited]=(await(await t.handler(req(t.owner))).json()).manualQueue;
 assert.equal(edited.atr14,120);assert.equal(edited.draft.stop,104.98765);
 assert.equal((await t.handler(req(t.owner,decision(created.id,created.revision)))).status,409);
 assert.equal((await t.handler(req(t.owner,decision(created.id,modified.revision)))).status,200);
 const r=await(await t.handler(req(t.viewer))).json();
 assert.equal(r.canAuthor,undefined);assert.equal(r.manualQueue,undefined);assert.equal(r.queue,undefined);
 const [published]=r.published;
 assert.equal(published.source,undefined);assert.equal(published.atr14,undefined);assert.equal(published.draft,undefined);
 assert.equal(published.manual,true);assert.equal(published.title,'A changed title');assert.equal(published.symbol,'NASDAQ:MSFT');
 assert.deepEqual(published.scenario,{side:'short',entry:101,stop:104.98765,target:80});
 assert.equal((await t.make({ASAF_TWELVE_PRIVATE_TRIAL:'true'})(req(t.viewer))).status,403);
 assert.equal((await t.make({},t.when+SETUP_WEEK_MS-1)(req(t.viewer))).status,200);
 assert.equal((await t.make({},t.when+SETUP_WEEK_MS)(req(t.viewer))).status,403);
});

test('manual drafts validate explicit prices and ATR independently, require authored analysis, and preserve a short stop',async()=>{
 const t=setup();
 for(const misfit of [{ownAnalysis:false},{stop:null},{stop:0},{stop:-1},{stop:'97'},{stop:100},{stop:1e13},{source:'Twelve Data'},{symbol:'<br>'},{side:'other'},{atr14:-1},{atr14:0},{atr14:1e13},{entry:'100'},{target:90},{analysis:''},{analysis:'b\u202e'},{title:'two\nlines'}])
  assert.equal((await t.handler(req(t.owner,create({...example,...misfit})))).status,400,JSON.stringify(misfit));
 assert.equal((await t.handler(req(t.owner,{...create(),decision:'approved'}))).status,400);
 const missingStop={...example};delete missingStop.stop;
 assert.equal((await t.handler(req(t.owner,create(missingStop)))).status,400);
 const out=await t.handler(req(t.owner,create({...example,side:'short',atr14:120,stop:102.345678,target:80})));
 assert.equal(out.status,200);
 const state=await(await t.handler(req(t.owner))).json();
 assert.equal(state.manualQueue[0].scenario.stop,102.345678);assert.equal(state.manualQueue[0].atr14,120);
});

test('a stale write fails rather than clobbering manual drafts',async()=>{
 const t=setup();t.failWrite();
 assert.equal((await t.handler(req(t.owner,create()))).status,409);
 assert.deepEqual((await(await t.handler(req(t.owner))).json()).manualQueue,[]);
});

test('manual approval moves to owner-only history at seven days and retains a private outcome',async()=>{
 const t=setup(),draft=await(await t.handler(req(t.owner,create()))).json(),id=draft.id;
 await t.handler(req(t.owner,decision(id,draft.revision)));
 const mark={action:'set-archive-outcome',id,status:'success'};
 assert.equal((await t.handler(req(t.owner,mark))).status,404);
 const h=t.make({},t.when+SETUP_WEEK_MS);
 assert.equal((await h(req(t.admin,mark))).status,403);
 assert.equal((await h(req(t.viewer,mark))).status,403);
 assert.equal((await h(req(t.owner,mark))).status,200);
 const state=await(await h(req(t.owner))).json();assert.deepEqual(state.published,[]);
 assert.equal(state.archive[0].id,id);assert.deepEqual(state.archive[0].outcome,{status:'success',reason:'owner'});
 await h(req(t.owner,create({...example,symbol:'NASDAQ:NEW'})));
 assert.equal((await(await h(req(t.owner))).json()).archive[0].id,id);
 assert.equal((await h(req(t.owner,{...mark,status:'automatic'}))).status,200);
 assert.equal((await(await h(req(t.owner))).json()).archive[0].outcome.status,'open');
});
