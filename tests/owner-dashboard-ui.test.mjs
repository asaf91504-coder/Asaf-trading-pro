import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {dashboardCopy,dashboardFields} from '../owner-dashboard-copy.mjs';
const source=readFileSync(new URL('../owner-dashboard-ui.mjs',import.meta.url),'utf8').replace(/^import .*\n/gm,'');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function el(tag){return {tag,children:[],hidden:false,textContent:'',append(...nodes){this.children.push(...nodes)},prepend(...nodes){this.children.unshift(...nodes)},replaceChildren(){this.children=[]},setAttribute(){}};}
async function page({owner=true,delayed=false}={}){
 const host=el('div'),events={},calls=[],authState={authenticated:true,memberId:'owner'};
 let resolve;
 const context={authState,dashboardCopy,dashboardFields,AbortSignal,document:{documentElement:{lang:'he'},getElementById:()=>host,createElement:el},window:{addEventListener:(type,fn)=>events[type]=fn},fetch:async(url)=>{
  calls.push(url);
  if(url.endsWith('/account'))return {ok:true,json:async()=>({owner,memberId:'owner'})};
  if(delayed)await new Promise(r=>{resolve=r});
  return {ok:true,json:async()=>({asOf:'2026-12-23T14:00:00Z',...Object.fromEntries(dashboardFields.map(k=>[k,5]))})};
 }};
 vm.runInNewContext(source,context);await tick();
 const section=host.children[0],button=section.children[1],grid=section.children[3];
 return {context,events,calls,section,button,grid,release:()=>resolve()};
}
test('only owner sees dashboard; no data request until refresh is clicked',async()=>{
 const p=await page();assert.equal(p.section.hidden,false);assert.equal(p.calls.length,1);
 await p.button.onclick();assert.equal(p.grid.children.length,dashboardFields.length);assert.equal(p.grid.children[0].children[1].textContent,'5');
 const n=await page({owner:false});assert.equal(n.section.hidden,true);await n.button.onclick();assert.equal(n.calls.length,1);
});
test('logout removes data and late response cannot show customer counts',async()=>{
 const p=await page({delayed:true}),pending=p.button.onclick();
 p.context.authState.authenticated=false;p.context.authState.memberId=null;await p.events['asaf:auth']();
 p.release();await pending;assert.equal(p.section.hidden,true);assert.equal(p.grid.children.length,0);
});
