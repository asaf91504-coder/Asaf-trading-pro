import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const ui=readFileSync(new URL('../night-violet-ui.mjs',import.meta.url),'utf8');
const finish=ui.slice(ui.lastIndexOf("body.classList.add('nv-app')"));

test('the server document supplies the new theme and a recovery screen before JavaScript loads',()=>{
 assert.match(html,/<body class="terminal-app nv-app" data-nv-state="loading">/);
 assert.ok(html.indexOf('id="nv-first-paint"')<html.indexOf('<body'));
 assert.match(html,/body\[data-nv-state="loading"\][^}]+visibility:hidden!important/);
 assert.match(html,/<div id="nvStartup" role="status"/);
 assert.match(html,/<button[^>]*onclick="location.reload\(\)"[^>]*>רענון<\/button>/);
 assert.match(html,/src="\/night-violet-ui\.mjs\?v=/);
});
function environment(fail=false){
 const calls=[],body={dataset:{nvState:'loading'},classList:{add:value=>calls.push(value)}};
 const context={body,sync:()=>{calls.push('sync');if(fail)throw Error('dependency failed');},window:{dispatchEvent:()=>calls.push('layout')},Event,$:id=>({remove:()=>calls.push('remove:'+id)})};
 return {calls,body,context};
}
test('successful shell setup releases the loading screen after layout is ready',()=>{
 const {calls,body,context}=environment();vm.runInNewContext(finish,context);
 assert.equal(body.dataset.nvState,'ready');
 assert.deepEqual(calls,['nv-app','sync','layout','remove:nvStartup']);
});
test('a failed shell never releases the legacy layout or removes recovery',()=>{
 const {calls,body,context}=environment(true);assert.throws(()=>vm.runInNewContext(finish,context),/dependency failed/);
 assert.equal(body.dataset.nvState,'loading');assert.deepEqual(calls,['nv-app','sync']);
});
