import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import community from '../netlify/functions/community.mjs';
import assistants from '../netlify/functions/community-assistants.mjs';
import refresh from '../netlify/functions/community-assistant-refresh.mjs';
import {workspaceReturnPath} from '../workspace-return.mjs';
import {launchTranslations} from '../launch-translations.mjs';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('community is removed from the rendered workspace and its module is not loaded',()=>{
 const html=read('index.html');
 assert.doesNotMatch(html,/data-tab="community"|id="community"|src="\.\/community-ui\.mjs"/);
 for(const tab of ['overview','scanner','charts','news','chat','risk','watch'])assert.match(html,new RegExp('data-tab="'+tab+'"'));
 assert.match(html,/href="\/setups\.html"/);
 assert.match(html,/id="journalLink"/);
 assert.doesNotMatch(read('subscription.html'),/קהילה/);
 for(const lang of ['en','es','ar','fr','de','pt','ru','zh','ja'])assert.ok(launchTranslations[lang]['רשימת מעקב ושיחות'],lang);
});
test('old community links go to overview without breaking legitimate routes',()=>{
 const origin='https://asafpro.com';
 assert.equal(workspaceReturnPath('/?tab=community',origin),'/?tab=overview');
 assert.equal(workspaceReturnPath('/?tab=charts&symbol=AAPL',origin),'/?tab=charts&symbol=AAPL');
 assert.match(read('research-workspace.mjs'),/requestedTab==='community'\?'overview'/);
});
test('deployed community and assistant endpoints reject reads and writes without auth or provider requests',async()=>{
 for(const handler of [community,assistants,refresh])for(const method of ['GET','POST']){
  const res=await handler(new Request('https://asafpro.com/.netlify/functions/community',{method}));
  assert.equal(res.status,403);assert.equal((await res.json()).code,'community_disabled');assert.equal(res.headers.get('cache-control'),'no-store');
 }
 assert.doesNotMatch(read('netlify.toml'),/\[functions\."community-assistant-refresh"\]/);
});
