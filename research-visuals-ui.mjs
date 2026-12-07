import {scannerVisualModel,setupVisualModel} from './research-visuals-core.mjs';
import {visualCopy} from './research-visuals-copy.mjs';

const language=()=>document.documentElement.lang||'he';
const copy=(key,values)=>visualCopy(key,language(),values);
const number=value=>Number.isFinite(value)?value.toLocaleString(language(),{maximumFractionDigits:2}):'—';
const percent=value=>Number.isFinite(value)?(value>0?'+':'')+number(value)+'%':'—';
const el=(tag,text='',className)=>{const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node};
const root=tag=>{const node=el(tag,'','research-visuals');node.translate=false;return node};
function valueCell(label,value,className=''){
 const cell=el('div','','rv-metric '+className),term=el('dt',label),valueNode=el('dd');
 const bdi=el('bdi',value);valueNode.append(bdi);cell.append(term,valueNode);return cell;
}
function renderOverview(host,records,{dirty=false,open,limit=50}={}){
 const model=scannerVisualModel(records,{limit}),{counts,tiles}=model;host.replaceChildren();
 const heading=el('h3',copy('title')),caption=el('p',copy('scope'),'rv-caption');host.append(heading,caption);
 if(!counts.total){host.append(el('p',copy('empty'),'rv-empty'));return;}
 if(dirty)host.append(el('p',copy('dirty'),'rv-notice'));
 const metrics=el('dl','','rv-summary');
 for(const [key,n] of [['total',counts.total],['matches',dirty?null:counts.matches],['up',counts.up],['down',counts.down]])metrics.append(valueCell(copy(key),n===null?'—':number(n),key==='up'?'rv-positive':key==='down'?'rv-negative':''));
 host.append(metrics);
 const distribution=el('div','','rv-distribution');distribution.setAttribute('aria-hidden','true');
 for(const direction of ['up','down','flat','unknown'])if(counts[direction]){const part=el('span','','rv-'+direction);part.style.width=(counts[direction]/counts.total*100)+'%';distribution.append(part)}
 host.append(distribution);
 const legend=el('p','','rv-caption rv-legend');
 for(const direction of ['up','down','flat','unknown'])legend.append(el('span',copy(direction)+': '+number(counts[direction]),'rv-legend-'+direction));
 host.append(legend);
 const dates=el('p',copy('date')+': '+model.dates.join(' · '),'rv-caption');host.append(dates);
 const map=el('div','','rv-heatmap');map.setAttribute('aria-label',copy('heatmap'));
 for(const tile of tiles){
  const button=el('button','','rv-tile rv-'+tile.direction);button.type='button';
  const ticker=el('bdi',tile.symbol,'rv-symbol'),change=el('bdi',percent(tile.change),'rv-change');ticker.dir=change.dir='ltr';
  button.append(ticker,change);button.title=tile.symbol+' · '+copy('date')+': '+tile.asOf;
  button.setAttribute('aria-label',button.title+' · '+(tile.change===null?copy('unknown'):percent(tile.change)));
  button.onclick=()=>open(tile.record);map.append(button);
 }
 host.append(map,el('p',copy('shown',{shown:number(tiles.length),total:number(counts.total)}),'rv-caption'));
}
export function mountScannerVisuals({open}){
 const scanner=root('section');document.getElementById('scanSummary').after(scanner);
 const home=root('section');home.hidden=true;document.querySelector('.nv-overview-grid')?.before(home);
 return {render(records,{dirty=false}={}){
  renderOverview(scanner,records,{dirty,open});
  home.hidden=!records.length;
  if(records.length)renderOverview(home,records,{dirty,open:record=>{document.querySelector('[data-tab="charts"]')?.click();open(record);},limit:12});
  else home.replaceChildren();
 }};
}

export function scannerBreakdown(record){
 const details=root('details');details.classList.add('rv-breakdown');details.append(el('summary',copy('breakdown')));
 const m=record.metrics||{},metrics=el('dl','','rv-details');
 for(const [key,value] of [['above20',m.aboveMA20],['above150',m.aboveMA150]])metrics.append(valueCell(copy(key),value===true?copy('yes'):value===false?copy('no'):copy('unavailable')));
 metrics.append(valueCell(copy('atr'),Number.isFinite(m.atrPercent)?number(m.atrPercent)+'%':copy('unavailable')));
 const volume=m.volumeComparison==='verified'&&Number.isFinite(m.relativeVolume)?number(m.relativeVolume)+'×':copy('unavailable');
 metrics.append(valueCell(copy('volume'),volume+(m.volumeCoverage==='partial'?' · '+copy('partial'):'')));
 details.append(metrics,el('p',copy('date')+': '+record.asOf,'rv-caption'));return details;
}

export function setupBreakdown(scenario,atr14){
 const model=setupVisualModel(scenario,atr14);if(!model)return null;
 const details=root('details');details.classList.add('rv-breakdown');details.append(el('summary',copy('breakdown')));
 const metrics=el('dl','','rv-details');
 metrics.append(valueCell(copy('risk'),number(model.riskPercent)+'%','rv-negative'),valueCell(copy('reward'),number(model.rewardPercent)+'%','rv-positive'));
 if(model.stopAtrMultiple!==null)metrics.append(valueCell(copy('stopAtr'),number(model.stopAtrMultiple)+'×'));
 details.append(metrics);
 const bar=el('div','','rv-plan-bar');bar.setAttribute('aria-hidden','true');
 for(const [kind,share] of [['risk',model.riskShare],['reward',model.rewardShare]]){const part=el('span','','rv-plan-'+kind);part.style.width=share*100+'%';bar.append(part)}
 details.append(bar);return details;
}
