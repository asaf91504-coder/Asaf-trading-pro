import assert from 'node:assert/strict';
import {indicatorSnapshot} from './chart-indicators.mjs';
import {peerATR,atrReport} from './server/checked-finance.mjs';
const series=(length,range)=>Array.from({length},(_,i)=>({
 date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),
 high:100+range/2,low:100-range/2,open:100,close:100,volume:100
}));
function row(symbol,bars){
 return {symbol,...peerATR({indicators:indicatorSnapshot(bars),close:100,lastCandleTime:bars.at(-1).date})};
}
const a=series(40,5),b=series(40,2);
b.at(-1).high=115;
const compare=pairs=>Object.fromEntries(pairs.map(([symbol,bars])=>[symbol,row(symbol,bars)]));
const pairs=[['AAA',a],['BBB',b]],result=compare(pairs);
assert.deepEqual(result,compare([...pairs].reverse()));
assert.equal(result.BBB.atr14,3);
assert.equal(result.BBB.atr14Previous20.mean,2);
assert.equal(result.BBB.atrChangePct,50);
const down=peerATR({indicators:{atr14:4,atr14Previous20:{mean:5}},close:100,lastCandleTime:'2025-02-09'});
assert.equal(down.atrChangePct,-20);
const short=row('CCC',series(34,4));
assert.equal(short.atr14Previous20,null);
assert.equal(short.atr14,4);
assert.equal(short.atrChangePct,null);
assert.equal(row('CCC',series(35,4)).atr14Previous20.mean,4);
assert.equal(row('ZZZ',series(40,0)).atrChangePct,null);
const report=atrReport('השווה ATR לממוצע 20',{rows:[{symbol:'AAA',...down},result.BBB,short],sameSession:false},'he');
assert.match(report,/תאריכי הייחוס שונים/);
assert.match(report,/אין מספיק נתונים/);
assert.match(report,/-20%/);
assert.match(report,/\+50%/);
console.log(report);

// Exercise viewport events independently of the browser's keyboard implementation.
import {mountChatViewport} from './chat-interaction.mjs';
const events=()=>new EventTarget();
const viewport=Object.assign(events(),{height:360,offsetTop:7});
const props=new Map(),buttons=[],frames=[];
const chat={classList:{contains:()=>false,toggle:(_,v)=>props.set('active',v)},
 style:{setProperty:(k,v)=>props.set(k,v)},prepend:b=>{b.isConnected=true}};
const input=Object.assign(events(),{form:{querySelector:events},value:'א'.repeat(300)});
let y=120;
const message={getBoundingClientRect:()=>({top:y-log.scrollTop,bottom:y-log.scrollTop+60})};
const log=Object.assign(events(),{closest:()=>chat,scrollHeight:1200,clientHeight:250,scrollTop:120,
 children:[message],getBoundingClientRect:()=>({top:0}),after(){},contains:n=>n===message});
globalThis.window=Object.assign(events(),{visualViewport:viewport});
globalThis.document={documentElement:{lang:'he'},activeElement:input,createElement:()=>{
 const b=events();buttons.push(b);return b;
}};
globalThis.matchMedia=()=>({matches:true});
globalThis.requestAnimationFrame=f=>frames.push(f);
globalThis.MutationObserver=class {observe(){}};
const ui=mountChatViewport(log,input);
log.dispatchEvent(new Event('scroll'));
for(const height of [360,152,360]){
 viewport.height=height;
 y=height===152?80:120;
 viewport.dispatchEvent(new Event('resize'));
 frames.shift()();
 assert.equal(props.get('--visible-chat-height'),height+'px');
 assert.equal(props.get('--visible-chat-top'),'7px');
 assert.equal(log.scrollTop,y);
}
document.activeElement=null;
input.dispatchEvent(new Event('blur'));
frames.shift()();
assert.equal(props.get('active'),false);
assert.equal(input.value,'א'.repeat(300));
ui.notify(message);
assert.equal(log.scrollTop,120);
assert.equal(buttons[0].hidden,false);
buttons[0].onclick();
assert.equal(buttons[0].hidden,true);
assert.equal(log.scrollTop,log.scrollHeight);
console.log('Viewport event checks passed');
