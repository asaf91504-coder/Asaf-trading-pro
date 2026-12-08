import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {watchRecords,normalizeSymbol} from '../workspace-core.mjs';
import {assetCompanyName,watchRecordMatches} from '../asset-search.mjs';
import {helpCopy} from '../beginner-help-copy.mjs';

const workspace=readFileSync(new URL('../workspace-tools.mjs',import.meta.url),'utf8');
const terminal=readFileSync(new URL('../terminal-ui.mjs',import.meta.url),'utf8');
const renderCards=workspace.slice(workspace.indexOf('function render(){'),workspace.indexOf("$('addWatch').onclick"));
const renderRail=terminal.slice(terminal.indexOf('function renderWatch(){'),terminal.indexOf("window.addEventListener('asaf:watch-changed'"));
function element(tag='div'){
 return {tag,dataset:{},children:[],textContent:'',classList:{toggle(){}},
  append(...children){this.children.push(...children)},replaceChildren(...children){this.children=[...children]},
  setAttribute(name,value){this[name]=value},
  querySelectorAll(selector){return selector==='article[data-watch-symbol]'?this.children.filter(node=>node.tag==='article'&&node.dataset.watchSymbol):[]}
 };
}
test('default watch cards open canonical symbols even when company headings contain Hebrew or change language',()=>{
 const nodes={watchRows:element(),watchSearch:{value:''},watchCount:element(),symbol:{value:'NYSEARCA:SPY'}};
 const watchList=element(),opened=[];
 const context={
  $:id=>nodes[id],document:{createElement:element,documentElement:{lang:'he'}},window:{},
  watch:watchRecords(['NASDAQ:AAPL','NASDAQ:NVDA']),watchRecords,normalizeSymbol,assetCompanyName,watchRecordMatches,helpCopy,
  watchData:()=>null,watchQuotes:new Map(),watchImages:new Map(),quotes:new Map(),
  localStorage:{getItem:()=>null},watchList,openAssetOnDaily:symbol=>opened.push(symbol)
 };
 vm.createContext(context);vm.runInContext(renderCards+'\nrender();',context);
 assert.match(nodes.watchRows.children[0].children[0].textContent,/Apple.*אפל.*NASDAQ:AAPL/);
 vm.runInContext(renderRail+'\nrenderWatch();',context);
 assert.equal(watchList.children[0]['aria-label'],'פתח גרף NASDAQ:AAPL');
 watchList.children[0].onclick();watchList.children[1].onclick();
 assert.deepEqual(opened,['NASDAQ:AAPL','NASDAQ:NVDA']);
 nodes.watchRows.children[0].children[0].textContent='公司名称 · NASDAQ:AAPL';
 vm.runInContext('renderWatch();',context);watchList.children[0].onclick();
 assert.equal(opened.at(-1),'NASDAQ:AAPL');
});
