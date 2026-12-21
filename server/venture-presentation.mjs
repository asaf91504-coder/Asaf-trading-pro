import {researchPrice} from '../research-price.mjs';
import {chartLabel,chartLabelLanguage,translatedChartMark} from '../chart-labels.mjs';
import {marketCoverage,marketCapAvailable} from '../market-quality.mjs';
import {chartReadingSummary} from './chart-reading-summary.mjs';
import {comparableDailyVolume} from '../comparable-volume.mjs';
import {Resvg} from '@resvg/resvg-js';
import {resolve} from 'node:path';
import {chartIndicators} from '../chart-indicators.mjs';
import {executeChartActions,chartAnnotationReceipt} from '../chart-command-controller.mjs';
import {validateChartActions} from '../chat-chart-actions.mjs';
import {MarketError} from './market-feed.mjs';
import {entryStopScenario} from '../entry-stop-scenario.mjs';
import {prepareAnalysisCandles} from '../candle-quality.mjs';

const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const number=researchPrice;
// Bundle licensed fonts, including Hebrew and CJK: no system-font dependency.
export function rasterFontOptions(){return {loadSystemFonts:false,fontFiles:['chart-sans.ttf','chart-cjk.ttf'].map(file=>resolve(process.env.LAMBDA_TASK_ROOT||process.cwd(),'server-assets',file)),defaultFontFamily:'DejaVu Sans'}}
// This SVG stays on the server. Only rasterized PNG pixels cross the boundary.
export async function ventureChart(snapshot,input=[],options={}){
 try{const checked=prepareAnalysisCandles(snapshot.bars,{...snapshot,minBars:21});snapshot={...snapshot,bars:checked.bars,...(checked.quality?{latestBarMayBePartial:false}:{}),dataQuality:snapshot.dataQuality||checked.quality,latestBarTime:checked.bars.at(-1).date};}catch(e){throw new MarketError(e.message,422);}
 const imageLanguage=chartLabelLanguage(options.language),label=key=>chartLabel(imageLanguage,key),rtl=['he','ar'].includes(imageLanguage);
 const text=(value,x,y,size=14,color='#d9e8fa',directional=true)=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}"${directional?` direction="${rtl?'rtl':'ltr'}" text-anchor="${rtl?'end':'start'}"`:' direction="ltr" text-anchor="end"'}>${escape(value)}</text>`;
 const actions=validateChartActions(input);
 if(actions.some(a=>a.type==='symbol'))throw new MarketError('בחר מניה בשדה הסימול.',400);
 const bars=snapshot.bars,indicators=new Set(['MA20','MA150']);let annotations=[],style='candles';
 const israel=snapshot.market==='IL'&&snapshot.currency==='ILS'&&snapshot.priceUnit==='major';
 const supported=new Set(['MA20','MA150','MA50','MA100','MA200','EMA50']);
 if(actions.some(a=>a.type==='indicator'&&!supported.has(a.indicator)))throw new MarketError('בתמונת המחקר נתמכים MA20/50/100/150/200 ו־EMA50. מדדים נוספים זמינים בניתוח הצ׳אט.',400);
 if(actions.some(a=>a.type==='style'&&!['candles','line'].includes(a.style)))throw new MarketError('בתמונת המחקר זמינים נרות וקו.',400);
 const receipt=await executeChartActions(actions,{getSymbol:()=>snapshot.symbol,getData:()=>snapshot,getTradeScenario:side=>options.scanner?(options.tradeScenario?.side===side?options.tradeScenario:{available:false}):entryStopScenario(bars,{...snapshot,provenance:'server-provider-cache'},side),applyRender(items){for(const a of items){if(a.type==='indicator')a.enabled?indicators.add(a.indicator):indicators.delete(a.indicator);if(a.type==='style')style=a.style;if(a.type==='clear_annotations')annotations=[];if(a.type==='annotations')annotations=a.items}},fetchData(){throw Error('Unexpected data load')}});
 const W=1200,H=690,left=70,right=90,top=85,bottom=510,visible=bars.slice(-(options.visibleCandles===200?200:120)),start=bars.length-visible.length;
 const computed=chartIndicators(bars),series={MA20:computed.sma20,MA50:computed.sma50,MA100:computed.sma100,MA150:computed.sma150,MA200:computed.sma200,EMA50:computed.ema50};
 // Some indicator implementations use ma instead of sma; compute SMA directly.
 for(const id of indicators)if(id.startsWith('MA')){const period=Number(id.slice(2));series[id]=bars.map((_,i)=>i+1<period?null:bars.slice(i+1-period,i+1).reduce((sum,b)=>sum+b.close,0)/period)}
 const prices=visible.flatMap(b=>[b.low,b.high]);for(const a of annotations)if(['support','resistance'].includes(a.kind)||/^(BREAK|STOP|MEASURED)/.test(a.label||''))prices.push(...a.points.map(p=>p.price));for(const id of indicators)prices.push(...series[id].slice(start).filter(Number.isFinite));
 let low=Math.min(...prices),high=Math.max(...prices);const pad=(high-low||high*.05)*.08;low-=pad;high+=pad;
 const step=(W-left-right)/visible.length,x=i=>left+(i+.5)*step,y=p=>bottom-(p-low)/(high-low)*(bottom-top);
 const times=rtl?text(label('last')+':',1175,57,13)+text(snapshot.latestBarTime,1100,57,13,'#d9e8fa',false)+text(label('received')+':',880,57,13)+text(snapshot.receivedAt,820,57,13,'#d9e8fa',false):text(label('last')+': '+snapshot.latestBarTime,25,57,13)+text(label('received')+': '+snapshot.receivedAt,550,57,13);
 let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="1200" height="690" fill="#101b2a"/><g font-family="DejaVu Sans,Noto Sans CJK JP,Arial,sans-serif" fill="#d9e8fa">${text("ASAF PRO | "+snapshot.symbol+" | "+(snapshot.interval==='1day'?label('day'):snapshot.interval)+(israel?' | ILS | '+number(bars.at(-1).close):''),rtl?W-25:25,32,22)}${times}`;
 for(let i=0;i<=5;i++){const py=top+(bottom-top)*i/5,p=high-(high-low)*i/5;svg+=`<path d="M${left} ${py}H${W-right}" stroke="#29384b"/><text x="${W-right+8}" y="${py+5}" font-size="13">${number(p)}</text>`}
 svg+='<defs><clipPath id="plot"><rect x="70" y="85" width="1040" height="425"/></clipPath></defs><g clip-path="url(#plot)">';
 if(style==='line')svg+=`<polyline points="${visible.map((b,i)=>x(i)+','+y(b.close)).join(' ')}" fill="none" stroke="#5eead4" stroke-width="2"/>`;
 else visible.forEach((b,i)=>{const px=x(i),color=b.close>=b.open?'#42dbc0':'#fb7185',w=Math.max(2,step*.6);svg+=`<path d="M${px} ${y(b.high)}V${y(b.low)}" stroke="${color}"/><rect x="${px-w/2}" y="${Math.min(y(b.open),y(b.close))}" width="${w}" height="${Math.max(1,Math.abs(y(b.open)-y(b.close)))}" fill="${color}"/>`});
 const colors=['#38bdf8','#fbbf24','#c084fc','#fb923c','#a3e635','#f472b6'];let legend=[];
 [...indicators].forEach((id,j)=>{const points=series[id].slice(start).map((v,i)=>Number.isFinite(v)?x(i)+','+y(v):null).filter(Boolean);if(points.length)svg+=`<polyline points="${points.join(' ')}" fill="none" stroke="${colors[j]}" stroke-width="2"/>`;legend.push(text(id+(points.length?'':' · '+label('history')),rtl?W-25-j*190:25+j*190,620,14,colors[j]))});
 const positions=new Map(visible.map((b,i)=>[b.date,i]));
 const lineLabels=[],marks=[],accessibleLevels=[];
 for(const a of [...annotations].sort((a,b)=>Number(/^(BREAK|STOP|MEASURED)/.test(b.label||''))-Number(/^(BREAK|STOP|MEASURED)/.test(a.label||'')))){
  // Horizontal levels may start outside the visible 120-bar window.
  const horizontal=a.points.length===2&&a.points[0].price===a.points[1].price;
  const points=horizontal?[`${left},${y(a.points[0].price)}`,`${W-right},${y(a.points[0].price)}`]:a.points.filter(p=>positions.has(p.date)).map(p=>x(positions.get(p.date))+','+y(p.price));
  if(points.length<2)continue;
  const labels={support:'SUPPORT',resistance:'RESISTANCE',trendline:'TREND',neckline:'NECKLINE',headShoulders:'HEAD & SHOULDERS',inverseHeadShoulders:'INVERSE HEAD & SHOULDERS',doubleTop:'DOUBLE TOP',doubleBottom:'DOUBLE BOTTOM',cupHandle:'CUP & HANDLE'};
  const label=/^[A-Z]/.test(a.label||'')?a.label:(a.kind==='trendline'?(a.points.at(-1).price>a.points[0].price?'RISING TREND':'FALLING TREND'):labels[a.kind]||'PATTERN')+(horizontal?' '+number(a.points[0].price):'');
  const kind=label.startsWith('STOP')?'stop':label.startsWith('MEASURED')?'target':label.startsWith('BREAK')?'entry':a.kind;
  const color=kind==='stop'?'#fb7185':kind==='target'?'#c084fc':kind==='entry'?'#38bdf8':kind==='support'?'#a3e635':kind==='resistance'?'#fbbf24':kind==='trendline'?'#60a5fa':'#d8b4fe';
  marks.push({kind,color});
  // Approved derived horizontal research levels only, never candles or drawing endpoints.
  if(horizontal&&['support','resistance','entry','stop','target'].includes(kind)&&Number.isFinite(a.points[0].price)&&a.points[0].price>0&&accessibleLevels.length<12&&!accessibleLevels.some(level=>level.kind===kind&&level.price===a.points[0].price))accessibleLevels.push({kind,price:a.points[0].price});
  svg+=`<polyline points="${points.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="6 4"/>`;
  const anchorY=y(a.points.at(-1).price);let labelY=Math.max(top+15,Math.min(bottom-4,anchorY-4));
  while(lineLabels.some(v=>Math.abs(v-labelY)<15)&&labelY<bottom-20)labelY+=15;
  while(lineLabels.some(v=>Math.abs(v-labelY)<15)&&labelY>top+15)labelY-=15;
  if(anchorY>=top&&anchorY<=bottom){svg+=`<path d="M${left+4} ${anchorY}L${left+8} ${labelY}" stroke="${color}"/><text x="${rtl?W-right-10:left+10}" y="${labelY}" direction="${rtl?'rtl':'ltr'}" text-anchor="${rtl?'end':'start'}" fill="${color}" font-size="12">${escape(translatedChartMark(label,imageLanguage))}</text>`;lineLabels.push(labelY)}
 }
 svg+='</g>';
 const maxVolume=Math.max(0,...visible.map(b=>b.volume||0));
 if(maxVolume>0)visible.forEach((b,i)=>{if(!Number.isFinite(b.volume))return;const height=b.volume/maxVolume*48;svg+=`<rect x="${x(i)-step*.3}" y="${580-height}" width="${Math.max(2,step*.6)}" height="${height}" fill="${b.close>=b.open?'#42dbc0':'#fb7185'}" opacity=".6"/>`});
 const chartVolumeCoverage=snapshot.interval==='1day'?comparableDailyVolume(visible,snapshot,{verifyWholeSeries:true}).coverage:snapshot.volumeCoverage;
 const volumeLabel=label(chartVolumeCoverage==='consolidated'?'volumeFull':chartVolumeCoverage==='partial'?'volumePartial':'volumeUnknown');
 svg+=text(volumeLabel,rtl?W-25:25,528,12);
 for(const i of [0,Math.floor(visible.length/2),visible.length-1])svg+=`<text x="${x(i)}" y="595" text-anchor="middle" font-size="12">${escape(visible[i].date.slice(0,16))}</text>`;
 svg+=legend.join('')+text('Data provided by Twelve Data · '+label('footer'),rtl?W-25:25,650,13)+text(label(snapshot.interval==='1day'?'daily':'partial')+' '+label('research'),rtl?W-25:25,674,12)+'</g></svg>';
 const png=new Resvg(svg,{font:rasterFontOptions()}).render().asPng();
 // Historical endpoints can fall outside this image's visible window. The
 // receipt must count the same rendered marks as annotationCount.
 const messages=receipt.messages.map(message=>message===chartAnnotationReceipt(annotations.length)?chartAnnotationReceipt(marks.length):message);
 return {dataQuality:snapshot.dataQuality,indicatorAvailability:snapshot.dataQuality?.indicators,...(israel?{market:'IL',currency:'ILS',priceUnit:'major',instrumentType:snapshot.instrumentType}:{}),imageLanguage,readingSummary:chartReadingSummary(snapshot),presentation:'server-raster',source:'Twelve Data',symbol:snapshot.symbol,interval:snapshot.interval,receivedAt:snapshot.receivedAt,latestBarTime:snapshot.latestBarTime,candleCount:bars.length,chartSettings:{style,indicators:[...indicators],visibleRange:{start:visible[0].date,end:snapshot.latestBarTime}},indicatorLegend:[...indicators].map((id,i)=>({id,color:colors[i],available:series[id].slice(start).some(Number.isFinite)})),researchLegend:[...new Map(marks.map(m=>[m.kind,m])).values()],accessibleLevels,annotationCount:marks.length,firstVisibleBarTime:visible[0].date,exchangeTimezone:snapshot.exchangeTimezone,coverage:israel?snapshot.coverage:marketCoverage(snapshot.interval,chartVolumeCoverage),barPolicy:snapshot.barPolicy,latestBarMayBePartial:snapshot.latestBarMayBePartial,delayMinutes:snapshot.delayMinutes,cached:snapshot.cached===true,image:'data:image/png;base64,'+Buffer.from(png).toString('base64'),messages};
}

// Explicit allowlist: never spread a scan record, summary or pattern candidate.
export function ventureScanRecord(record,screen,methodology,opportunities=[],now=Date.now()){
 const s=record.summary;
 const last=record.bars?.at(-1),previous=record.bars?.at(-2);
 const comparable=record.latestBarMayBePartial!==true&&last?.date===s.date&&/^\d{4}-\d{2}-\d{2}$/.test(last?.date||'')&&/^\d{4}-\d{2}-\d{2}$/.test(previous?.date||'')&&previous.date<last.date&&Number.isFinite(last.close)&&last.close>0&&Number.isFinite(previous.close)&&previous.close>0;
 const dailyChangePercent=comparable?(last.close/previous.close-1)*100:null;
 return {dataQuality:record.dataQuality,indicatorAvailability:record.summary?.indicatorAvailability,presentation:'derived-only',source:'Twelve Data',symbol:record.symbol,receivedAt:record.receivedAt,asOf:s.date,coverage:record.coverage,barPolicy:record.barPolicy,
  previousAsOf:comparable?previous.date:null,
  metrics:{dailyChangePercent:Number.isFinite(dailyChangePercent)?dailyChangePercent:null,aboveMA20:s.aboveMA20,aboveMA150:s.aboveMA150,atrPercent:s.atrPercent,relativeVolume:record.volumeComparison?.status==='verified'?s.volumeRatio:null,volumeComparison:record.volumeComparison?.status||'unverifiable',volumeCoverage:record.volumeComparison?.coverage||null,rsi14:s.rsi14,adx14:s.adx14,supertrendDirection:s.supertrendDirection},
  marketCapStatus:marketCapAvailable(record,now)?'available':'unavailable',
  company:marketCapAvailable(record,now)?{marketCapUsd:record.fundamentals.marketCap,receivedAt:record.fundamentals.receivedAt,asOf:record.fundamentals.asOf||null}:null,
  patterns:(record.research?.candidates||[]).map(c=>({kind:c.kind,label:c.label,stage:c.stage,movePercent:c.scenario?.movePercent??null,riskReward:c.scenario?.riskReward??null,side:c.scenario?.side??null})),
  opportunities:opportunities.map(({side,status,eligible,rank,reasons})=>({side,status,eligible,rank,reasons})),
  screen:{matches:screen.matches,reasons:screen.reasons},...(methodology?{methodology:{version:methodology.version,side:methodology.side,eligible:methodology.eligible,stage:methodology.stage,label:methodology.label,checks:methodology.checks.map(({key,passed,reason})=>({key,passed,reason})),warnings:methodology.warnings,ma150Context:methodology.ma150Context,stopAtrMultiple:2}}:{})};
}
