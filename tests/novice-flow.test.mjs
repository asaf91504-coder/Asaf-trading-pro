import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {flowCopies,flowCopy} from '../novice-flow-copy.mjs';
import {activeAdvancedCriteria} from '../scanner-active-criteria.mjs';
import {asafScannerPreset} from '../scanner-presets.mjs';
import {setupScanStatus} from '../setup-scan-status.mjs';
import {visibleSetups} from '../server/setup-review.mjs';
import {workspaceReturnPath,workspaceInfoPage} from '../workspace-return.mjs';
import {resumeWorkspaceChart} from '../workspace-chart-resume.mjs';

test('all ten languages provide complete flow copy and preserve progress counts',()=>{
 assert.equal(Object.keys(flowCopies).length,10);
 for(const [language,copy] of Object.entries(flowCopies)){
  assert.deepEqual(Object.keys(copy),Object.keys(flowCopies.he));
  for(const text of Object.values(copy))assert.ok(text.trim());
  const progress=flowCopy('inProgress',language,{processed:75,total:100});
  assert.match(progress,/75/);assert.match(progress,/100/);assert.doesNotMatch(progress,/\{\w+\}/);
 }
});
test('advanced summary covers enabled numeric and choice conditions, without claiming disabled RSI or ADX apply',()=>{
 assert.deepEqual(activeAdvancedCriteria(asafScannerPreset()),[]);
 const settings={...asafScannerPreset(),scanMinATR:2,scanMinScenarioRR:1.5,scanDIDirection:'up',scanSupertrend:'down',scanPattern:'double_bottom',scanSort:'scenario',scanOnlyMatches:true};
 assert.deepEqual(activeAdvancedCriteria(settings).map(x=>x.id),['scanMinATR','scanMinScenarioRR','scanDIDirection','scanSupertrend','scanPattern']);
 assert.deepEqual(activeAdvancedCriteria({...settings,scanRSIEnabled:true,scanADXEnabled:true}).slice(0,2),[{id:'scanRSIEnabled',value:'0–100'},{id:'scanADXEnabled',value:'≥ 25'}]);
});
test('setup progress is projected as counts only and is distinguished from a complete cycle',()=>{
 const scan={updatedAt:'2026-12-08T10:00:00Z',completedAt:'2026-12-08T09:00:00Z',nextUpdateAt:Date.parse('2026-12-08T10:01:00Z'),progress:{processed:75,total:100,complete:false,privateData:'never project'}};
 const view=visibleSetups({scan,book:{},candidates:[]},false,Date.now());
 assert.deepEqual(view.progress,{processed:75,total:100,complete:false});assert.equal(view.queue,undefined);
 const running=setupScanStatus(view,'he');assert.match(running,/עדכון התקדמות אחרון/);assert.match(running,/המשך הקבוצה הבאה/);assert.match(running,/75 מתוך 100/);assert.doesNotMatch(running,/סיום המחזור האחרון/);
 const complete=setupScanStatus({...view,progress:{processed:100,total:100,complete:true}},'he');
 assert.match(complete,/סיום המחזור האחרון/);assert.match(complete,/המחזור הבא מתוכנן/);assert.doesNotMatch(complete,/תוצאות ביניים/);
 const invalid=visibleSetups({scan:{...scan,progress:{processed:101,total:100,complete:false}},book:{},candidates:[]},false,Date.now());assert.equal(invalid.progress,undefined);
});
test('return context retains only an internal workspace tab and canonical symbol',()=>{
 const origin='https://asafpro.com';
 assert.equal(workspaceReturnPath('/?symbol=NASDAQ%3AAAPL&tab=charts&token=secret#private',origin),'/?tab=charts&symbol=NASDAQ%3AAAPL');
 assert.equal(workspaceReturnPath('/?symbol=NASDAQ%3AAAPL&tab=charts&resumeChart=1',origin),'/?tab=charts&symbol=NASDAQ%3AAAPL&resumeChart=1');
 for(const value of ['https://evil.example/?tab=charts','//evil.example/','javascript:alert(1)','/help','/?tab=admin','/?symbol=Apple אפל · NASDAQ:AAPL'])assert.equal(workspaceReturnPath(value,origin),null,value);
 assert.equal(workspaceInfoPage('/help'),true);assert.equal(workspaceInfoPage('/data-privacy.html'),true);assert.equal(workspaceInfoPage('/subscription.html'),false);
});
test('explicit chart returns wait for auth and only request the cached snapshot once',async()=>{
 const auth={checkAvailable:false,authenticated:false},calls=[],errors=[];let listener,replaced;
 resumeWorkspaceChart({url:'https://asafpro.com/?tab=charts&symbol=NASDAQ%3AAAPL&resumeChart=1',auth,
  listen:fn=>listener=fn,unlisten:()=>{},replace:url=>replaced=url.href,load:async options=>calls.push(options),report:error=>errors.push(error)});
 assert.equal(calls.length,0);assert.doesNotMatch(replaced,/resumeChart/);
 auth.checkAvailable=true;auth.authenticated=true;listener();listener();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,1);assert.equal(calls[0].cachedOnly,true);assert.equal(calls[0].fromChat,true);assert.equal(errors.length,0);
});
test('ordinary visits, unauthenticated returns and changed selections never load a chart',()=>{
 for(const [url,auth,isCurrent] of [
  ['https://asafpro.com/?tab=charts&symbol=AAPL',{checkAvailable:true,authenticated:true},()=>true],
  ['https://asafpro.com/?tab=charts&symbol=AAPL&resumeChart=1',{checkAvailable:true,authenticated:false},()=>true],
  ['https://asafpro.com/?tab=charts&symbol=AAPL&resumeChart=1',{checkAvailable:true,authenticated:true},()=>false]
 ]){let calls=0;resumeWorkspaceChart({url,auth,isCurrent,listen:()=>{},unlisten:()=>{},replace:()=>{},load:async()=>calls++,report:()=>{}});assert.equal(calls,0);}
});
test('help return uses native back for the matching workspace, while modified/new-tab navigation retains a safe href',()=>{
 const origin='https://asafpro.com',referrer=origin+'/?symbol=NASDAQ%3AAAPL&tab=charts';
 const handlers={},link={addEventListener:(name,fn)=>handlers[name]=fn};let backs=0,prevented=0;
 const source=readFileSync(new URL('../workspace-return-ui.mjs',import.meta.url),'utf8').replace(/^import .*\n/gm,'');
 const location={origin,href:origin+'/help?returnTo='+encodeURIComponent('/?tab=charts&symbol=NASDAQ%3AAAPL')};
 vm.runInNewContext(source,{URL,workspaceReturnPath,workspaceInfoPage,location,document:{referrer,getElementById:()=>null,querySelectorAll:()=>[link]},history:{length:2,back:()=>backs++}});
 assert.equal(link.href,'/?tab=charts&symbol=NASDAQ%3AAAPL');
 handlers.click({button:0,preventDefault:()=>prevented++});assert.equal(backs,1);assert.equal(prevented,1);
 handlers.click({button:0,ctrlKey:true,preventDefault:()=>prevented++});assert.equal(backs,1);assert.equal(prevented,1);
});
