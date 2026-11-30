import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {PLANS} from '../server/plans.mjs';
const source=readFileSync(new URL('../promotion-admin-ui.mjs',import.meta.url),'utf8').replace(/^import .*\n/gm,'');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function element(){return {children:[],value:'',hidden:true,disabled:false,textContent:'',append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},addEventListener(){},reportValidity(){return true}};}
async function page(owner=true){
 const nodes=new Map(),events={},bodies=[],get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
 get('promotionCode').value='ASAF10';get('promotionPercent').value='10';get('promotionPlan').value='all';get('promotionForm').elements=['promotionCode','promotionPercent','promotionPlan','promotionStarts','promotionExpires'].map(get);
 const authState={authenticated:true,memberId:'owner-id'},state={fail:null,afterCreate:null};let saved=[];
 const context={authState,PLANS,Date,AbortSignal,document:{documentElement:{lang:'he'},getElementById:get,createElement:element},window:{addEventListener:(type,fn)=>events[type]=fn},fetch:async(url,options)=>{
  if(url.endsWith('/account'))return Response.json({owner,memberId:authState.memberId});
  const body=JSON.parse(options.body);bodies.push(body);
  if(body.action==='create'){
   if(state.fail===body.planId)return Response.json({error:'Sync failed'},{status:503});
   saved.push({...body,monthlyPrice:Math.round(PLANS[body.planId].price*90)/100,enabled:true,synced:true});state.afterCreate?.();
  }
  return Response.json({promotions:saved,ready:true});
 }};
 vm.runInNewContext(source,context);await tick();return {get,events,bodies,authState,state};
}
test('owner form previews cent-exact prices and synchronizes every selected plan separately',async()=>{
 const p=await page();assert.equal(p.get('promotionAdmin').hidden,false);assert.match(p.get('promotionPreview').textContent,/starter: \$19.80/);assert.match(p.get('promotionPreview').textContent,/premium: \$130.50/);
 p.get('promotionForm').onsubmit({preventDefault(){}});await tick();
 assert.deepEqual(p.bodies.filter(b=>b.action==='create').map(b=>b.planId),Object.keys(PLANS));assert.equal(p.get('promotionList').children.length,4);assert.ok(p.get('promotionForm').elements.every(n=>!n.disabled));
});
test('customer cannot see management; losing the owner session stops the remaining PayPal plan requests',async()=>{
 const customer=await page(false);assert.equal(customer.get('promotionAdmin').hidden,true);assert.equal(customer.bodies.length,0);
 const owner=await page();owner.state.afterCreate=()=>{owner.authState.authenticated=false;owner.authState.memberId=null;owner.events['asaf:auth']();};
 owner.get('promotionForm').onsubmit({preventDefault(){}});await tick();assert.equal(owner.bodies.filter(b=>b.action==='create').length,1);assert.equal(owner.get('promotionAdmin').hidden,true);
});
test('partial synchronization failure stops the batch and displays the persisted per-plan status',async()=>{
 const p=await page();p.state.fail='plus';p.get('promotionForm').onsubmit({preventDefault(){}});await tick();
 assert.deepEqual(p.bodies.filter(b=>b.action==='create').map(b=>b.planId),['starter','plus']);assert.match(p.get('promotionMessage').textContent,/Sync failed/);assert.equal(p.get('promotionList').children.length,1);
});
