import {researchPrice} from './research-price.mjs';
import {validateChartActions} from './chat-chart-actions.mjs';
import {analyzeChartTools} from './chart-analysis-tools.mjs';

const kinds={cup_handle:'cupHandle',inverse_head_shoulders:'inverseHeadShoulders',head_shoulders:'headShoulders',double_bottom:'doubleBottom',double_top:'doubleTop',all:'patterns'};
export const chartAnnotationReceipt=count=>'סומנו '+count+' סימוני מחקר על הגרף. תבניות הן מועמדות לבדיקה, לא אישור לפריצה או תחזית.';
// Executes only declarative research/display tools. No trading, code, URLs or
// model-supplied price coordinates can enter this boundary.
export async function executeChartActions(input,tools){
 const actions=validateChartActions(input),messages=[];
 let changed=false,annotations=[],dataLoadAttempted=false,analysisMessages=[],analysisLimitations=[];
 const check=()=>{if(tools.signal?.aborted||tools.isCurrent?.()===false)throw new DOMException('Cancelled','AbortError')};
 check();
 const symbols=actions.filter(a=>a.type==='symbol');
 if(new Set(symbols.map(a=>a.symbol)).size>1)return {changed:false,messages:['אפשר לפתוח מניה אחת בכל בקשה. ציין איזו מניה לפתוח.']};
 const selected=symbols[0];
 if(selected){
  const current=tools.getSymbol(),same=selected.symbol===current||(!selected.symbol.includes(':')||!current.includes(':'))&&selected.symbol.split(':').at(-1)===current.split(':').at(-1);
  const crypto=/^COINLORE:/u.test(same?current:selected.symbol);
  if(!same){tools.selectSymbol(selected.symbol);changed=true;messages.push((crypto?'נבחר מטבע הקריפטו ':'נבחרה המניה ')+selected.symbol+'.');}
  else messages.push((crypto?'מטבע הקריפטו הפעיל: ':'המניה הפעילה: ')+current+'.');
 }
 // Fetch exactly once, only when explicitly requested actions need missing data.
 const needsData=selected||actions.some(a=>['levels','trendlines','tradelevels','pattern','style'].includes(a.type)||a.type==='indicator'&&a.enabled);
 if(needsData&&!tools.getData()){
  dataLoadAttempted=true;
  try{await tools.fetchData();check();messages.push('נתוני הספק נטענו לגרף.');changed=true;}
  catch(error){check();messages.push((/^COINLORE:/u.test(tools.getSymbol())?'לא נטענו נרות הקריפטו: ':'לא נטענו נתוני מניה: ')+error.message);}
 }
 for(const action of actions){
  check();
  if(action.type==='symbol')continue;
  if(['indicator','style','clear_annotations'].includes(action.type)){
   if(action.type==='clear_annotations'){annotations=[];analysisMessages=[];analysisLimitations=[];}
   tools.applyRender([action]);changed=true;
   const hasCandles=!!tools.getData()?.bars?.length;
   messages.push(action.type==='indicator'?(hasCandles?(action.enabled?'הופעל ':'הוסתר ')+action.indicator+'.':'נשמרה העדפה '+(action.enabled?'להצגת ':'להסתרת ')+action.indicator+'; אין עדיין נרות להצגה.'):action.type==='style'?(hasCandles?'סגנון הגרף עודכן ל־':'נשמרה העדפת סגנון ')+action.style+(hasCandles?'.':'; אין עדיין נרות להצגה.'):'סימוני הניתוח נוקו מהגרף.');
   continue;
  }
  const data=tools.getData();
  if(!data?.bars?.length){messages.push('לא בוצע סימון: אין נרות תואמים למניה שנבחרה.');continue;}
  if(action.type==='tradelevels'){
   const plan=tools.getTradeScenario?.(action.side);
   if(!plan?.available){messages.push('רמות כניסה וסטופ לא סומנו: אין תרחיש שרת מאומת.');continue;}
   const first=data.bars[0].date,last=plan.asOf;
   for(const [field,label,kind] of [['entry',action.side==='long'?'BREAKOUT ENTRY':'BREAKDOWN ENTRY','resistance'],['stop','STOP 2 ATR','support'],['target','MEASURED TARGET','resistance']])if(Number.isFinite(plan[field]))annotations.push({kind,label:label+' '+researchPrice(plan[field]),points:[{date:first,price:plan[field]},{date:last,price:plan[field]}]});
   analysisMessages.push('סומנו טריגר כניסה, סטופ ויעד מדוד כשזמין. הרמות מותנות ואינן הבטחת ביצוע.');continue;
  }
  const result=analyzeChartTools({bars:data.bars,latestBarMayBePartial:data.latestBarMayBePartial!==false,kind:action.type==='levels'?'supportResistance':action.type==='trendlines'?'trendlines':kinds[action.pattern]});
  let items=result.annotations;
  if(action.type==='levels'&&action.kind!=='both')items=items.filter(item=>item.kind===action.kind);
  annotations.push(...items);
  // A per-tool count is not the final count of chart markings. Likewise an
  // empty trendline result says nothing about support, resistance or a trade
  // scenario calculated by another tool in the same request.
  if(!items.length)analysisMessages.push(action.type==='trendlines'?'לא נמצא קו מגמה שעומד בתנאי הבדיקה.':action.type==='levels'?'לא נמצאו רמות תמיכה והתנגדות בנתונים שנטענו.':data.bars.some(bar=>bar.date.length!==10)?result.summary:'לא נמצאה תבנית שעומדת בתנאי הבדיקה.');
  if(result.limitations)analysisLimitations.push(...(Array.isArray(result.limitations)?result.limitations:[result.limitations]));
 }
 check();
 messages.push(...analysisMessages);
 if(annotations.length){
  // Preserve useful patterns before repetitive level lines, bounded renderer.
  annotations=[...new Map(annotations.map(a=>[JSON.stringify(a),a])).values()].slice(0,30);
  tools.applyRender([{type:'annotations',items:annotations}]);changed=true;
  messages.push(chartAnnotationReceipt(annotations.length));
 }
 if(analysisLimitations.length)messages.push([...new Set(analysisLimitations)].join(' '));
 return {changed,dataLoadAttempted,messages:[...new Set(messages)].filter(Boolean)};
}
