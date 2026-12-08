import test from 'node:test';
import assert from 'node:assert/strict';
import {createVentureChartView} from '../venture-chart-view.mjs';
function fixture(){
 const nodes=[],events=new Map();
 class Element{
  constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.style={setProperty(){}};this.hidden=false;nodes.push(this)}
  set textContent(value){this.text=String(value);this.children=[]}
  get textContent(){return (this.text||'')+this.children.map(c=>c.textContent).join(' ')}
  append(...items){this.children.push(...items)}
  replaceChildren(...items){this.text='';this.children=[...items]}
  after(node){this.afterNode=node}
  setAttribute(key,value){this.attrs[key]=value}
  removeAttribute(key){delete this.attrs[key];if(key==='src')delete this.src}
  showModal(){this.open=true}
  close(){this.open=false}
 }
 const panel=new Element('section');panel.id='localChartPanel';const empty=new Element('section');empty.id='chartEmpty';const body=new Element('body');
 const document={documentElement:{lang:'he'},body,getElementById:id=>nodes.find(n=>n.id===id),createElement:tag=>new Element(tag)};
 const window={addEventListener:(name,handler)=>events.set(name,handler)};
 return {nodes,events,document,window,panel};
}
test('normal and full-screen raster charts expose the same translated text alternative',()=>{
 const previousDocument=globalThis.document,previousWindow=globalThis.window,f=fixture();globalThis.document=f.document;globalThis.window=f.window;
 try{
  const view=createVentureChartView({clear(){}}),snapshot={presentation:'server-raster',image:'data:image/png;base64,YWJj',symbol:'NASDAQ:AAPL',interval:'1day',latestBarTime:'2026-12-04',readingSummary:{candleDirection:'up',changePercent:-2.5,ma20:'below',ma150:null,volumeTrend:'unverified'}};
  view.setSnapshot(snapshot);
  const reading=f.document.getElementById('ventureChartReading'),large=f.document.getElementById('ventureChartLargeReading');
  assert.equal(reading.hidden,false);assert.match(reading.textContent,/סגירה מעל הפתיחה/);assert.match(reading.textContent,/-2.5%/);
  assert.doesNotMatch(reading.textContent,/מחזור מול התקופה הקודמת|אין בסיס השוואה מאומת/);
  const image=f.nodes.find(n=>n.tagName==='img');assert.match(image.attrs['aria-describedby'],/ventureChartReading/);
  const expand=f.nodes.find(n=>n.tagName==='button'&&n.textContent==='מסך מלא');expand.onclick();
  assert.equal(large.textContent,reading.textContent);assert.equal(f.nodes.find(n=>n.tagName==='dialog').open,true);
  f.document.documentElement.lang='en';f.events.get('asaf:language')();assert.match(reading.textContent,/Chart in words/);assert.doesNotMatch(reading.textContent,/\p{Script=Hebrew}/u);
  assert.doesNotMatch(reading.textContent,/Volume versus the previous period|No verified comparison basis/);
  view.setSnapshot({...snapshot,readingSummary:{...snapshot.readingSummary,volumeTrend:'higher'}});
  assert.match(reading.textContent,/Volume versus the previous period Higher/);assert.equal(large.textContent,reading.textContent);
  view.setSnapshot(snapshot);assert.doesNotMatch(large.textContent,/Volume versus the previous period/);
  view.setSnapshot({...snapshot,readingSummary:undefined});assert.equal(reading.hidden,true);
  view.clear();assert.equal(f.panel.afterNode.hidden,true);assert.equal(f.nodes.find(n=>n.tagName==='dialog').open,false);
 }finally{globalThis.document=previousDocument;globalThis.window=previousWindow}
});
