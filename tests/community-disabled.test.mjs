import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import community from '../netlify/functions/community.mjs';
import assistants from '../netlify/functions/community-assistants.mjs';
import refresh from '../netlify/functions/community-assistant-refresh.mjs';
import {legacyCommunityPath,legacyCommunityNotice} from '../legacy-community-route.mjs';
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
 assert.match(read('research-workspace.mjs'),/requestedTab==='community'\?\(tabs\.some/);
 assert.match(read('research-workspace.mjs'),/notice.hidden=false/);
});
test('deployed community and assistant endpoints reject reads and writes without auth or provider requests',async()=>{
 for(const handler of [community,assistants,refresh])for(const method of ['GET','POST']){
  const res=await handler(new Request('https://asafpro.com/.netlify/functions/community',{method}));
  assert.equal(res.status,403);assert.equal((await res.json()).code,'community_disabled');assert.equal(res.headers.get('cache-control'),'no-store');
 }
 assert.doesNotMatch(read('netlify.toml'),/\[functions\."community-assistant-refresh"\]/);
});

test('legacy trial, desktop/mobile shared HTML and published plans have no community entry points',()=>{
 for(const file of ['index.html','finlogix-trial.html','subscription.html','help.html','guide/index.html','setups.html','journal.html']){
  const html=read(file);
  assert.doesNotMatch(html,/data-tab="community"|id="community"|src="[^"]*community-ui\.mjs"|href="[^"]*(?:tab=community|\/community(?:\.html)?)(?:["?&/])/i,file);
 }
 assert.match(read('index.html'),/id="legacyCommunityNotice" role="status" translate="no" hidden/);
 assert.match(read('finlogix-trial.html'),/id="legacyCommunityNotice" role="status" translate="no" hidden/);
});
test('all old paths get temporary one-hop redirects and localized status, not a permanent broken route',()=>{
 const config=read('netlify.toml');
 for(const path of ['/community','/community/','/community.html']){
  assert.equal(legacyCommunityPath(path),true);
  const block=config.split('[[redirects]]').find(s=>s.includes('from = "'+path+'"'));
  assert.ok(block?.includes('to = "/?tab=community"')&&block.includes('status = 302'),path);
  assert.equal(workspaceReturnPath(path,'https://asafpro.com'),'/?tab=overview');
 }
 assert.equal(legacyCommunityPath('/.netlify/functions/community'),false);
 assert.equal(workspaceReturnPath('https://elsewhere.test/community','https://asafpro.com'),null);
 for(const lang of ['he','en','es','ar','fr','de','pt','ru','zh','ja'])assert.ok(legacyCommunityNotice(lang).length>10,lang);
});
test('direct community create/assistant publishing requests are blocked before any network call',async()=>{
 const original=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;throw Error('unexpected network')};
 try{
  for(const [handler,action] of [[community,'create'],[assistants,'publish-update'],[assistants,'ask']]){
   const res=await handler(new Request('https://asafpro.com/.netlify/functions/community',{method:'POST',headers:{'content-type':'application/json',origin:'https://asafpro.com'},body:JSON.stringify({action})}));
   assert.equal(res.status,403);assert.equal((await res.json()).code,'community_disabled');
  }
  assert.equal(calls,0);
 }finally{globalThis.fetch=original}
});
