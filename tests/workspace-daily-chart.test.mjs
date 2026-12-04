import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../terminal-ui.mjs',import.meta.url),'utf8');
const opener=source.slice(source.indexOf('function openAssetOnDaily('),source.indexOf('const dataTools='));
test('opening from search or the quick watchlist discards the previous symbol’s interval',()=>{
 const events=[];
 const intervalControl={value:'15min',dispatchEvent:e=>events.push(e.type)};
 const inputs={
  symbol:{value:'SPY',dispatchEvent:e=>events.push(e.type)},
  marketFetch:{click(){events.push(['load',inputs.symbol.value,intervalControl.value])}}
 };
 const ctx={intervalControl,Event,$:id=>inputs[id],selectTab:tab=>events.push(tab)};
 vm.runInNewContext(opener+'\nopenAssetOnDaily("NVDA");',ctx);
 assert.deepEqual(events,['change','input','charts',['load','NVDA','1day']]);
 events.length=0;
 vm.runInNewContext(opener+'\nopenAssetOnDaily("AAPL");',ctx);
 assert.deepEqual(events,['input','charts',['load','AAPL','1day']]);
});
