import {legacyCommunityNotice} from './legacy-community-route.mjs';
import {nextTabIndex} from './workspace-navigation.mjs';
import {mountVentureScanner} from './venture-scanner-ui.mjs';
import {safeSourceUrl} from './scanner-core.mjs';
const $=id=>document.getElementById(id);
const scenarioLabel=document.createElement('label');scenarioLabel.textContent='כיוון תרחיש ';const scenarioSide=document.createElement('select');scenarioSide.id='scanScenarioSide';for(const [value,label] of [['any','לונג ושורט'],['long','לונג בלבד'],['short','שורט בלבד']]){const option=document.createElement('option');option.value=value;option.textContent=label;scenarioSide.append(option)}scenarioLabel.append(scenarioSide);$('scanPattern').closest('.row').append(scenarioLabel);
function download(name,type,content){const url=URL.createObjectURL(new Blob([content],{type})),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function clock(){$('workspaceClock').textContent=new Intl.DateTimeFormat(document.documentElement.lang||'he',{timeZone:'America/New_York',weekday:'short',hour:'2-digit',minute:'2-digit'}).format(new Date())}clock();setInterval(clock,60000);window.addEventListener('asaf:language',clock);
// Accessible tab semantics, keyboard navigation and a stable shareable location.
const tabs=[...document.querySelectorAll('[data-tab]')];document.querySelector('.tabs').setAttribute('role','tablist');document.querySelector('.tabs').setAttribute('aria-label','סביבת מסחר');
function tabState(){for(const b of tabs){b.setAttribute('role','tab');b.setAttribute('aria-controls',b.dataset.tab);b.setAttribute('aria-selected',String(b.classList.contains('active')));b.tabIndex=b.classList.contains('active')?0:-1;b.id='tab-'+b.dataset.tab;$(b.dataset.tab).setAttribute('role','tabpanel');$(b.dataset.tab).setAttribute('aria-labelledby',b.id)}}
for(const [index,b] of tabs.entries()){b.addEventListener('click',()=>{tabState();const url=new URL(location.href);url.searchParams.set('tab',b.dataset.tab);history.replaceState(null,'',url);b.scrollIntoView({block:'nearest',inline:'nearest',behavior:document.documentElement.dataset.reduceMotion==='true'||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})});b.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey)return;const i=nextTabIndex(index,tabs.length,e.key,document.documentElement.dir);if(i===null)return;e.preventDefault();const next=tabs[i];next.click();next.focus()})}tabState();
const requestedTab=new URL(location.href).searchParams.get('tab');
const initial=requestedTab==='community'?(tabs.some(b=>b.dataset.tab==='overview')?'overview':'charts'):requestedTab;
if(initial&&tabs.some(b=>b.dataset.tab===initial))tabs.find(b=>b.dataset.tab===initial).click();
if(requestedTab==='community'){
 const notice=$('legacyCommunityNotice');
 if(notice){
  const render=()=>{notice.textContent=legacyCommunityNotice(document.documentElement.lang);};
  render();notice.hidden=false;
  window.addEventListener('asaf:language',render);
  for(const tab of tabs)tab.addEventListener('click',()=>{notice.hidden=true;},{once:true});
 }
}
function filters(){return {minMarketCap:Number($('scanMinMarketCap').value),minPrice:Math.max(0,Number($('scanMinPrice').value)||0),minVolume:Math.max(0,Number($('scanMinVolume').value)||0),above20:$('scanAbove20').checked,minATR:Math.max(0,Number($('scanMinATR').value)||0),breakout20:$('scanBreakout20').checked,risingVolume:$('scanRisingVolume').checked,rsiEnabled:$('scanRSIEnabled').checked,minRSI:Number($('scanMinRSI').value),maxRSI:Number($('scanMaxRSI').value),macdAboveSignal:$('scanMACDSignal').checked,macdPositive:$('scanMACDPositive').checked,stochasticAboveSignal:$('scanStochastic').checked,obvRising:$('scanOBVRising').checked,adxEnabled:$('scanADXEnabled').checked,minADX:Number($('scanMinADX').value),diDirection:$('scanDIDirection').value,supertrendDirection:$('scanSupertrend').value,pattern:$('scanPattern').value,scenarioSide:$('scanScenarioSide').value,crossedOnly:$('scanPatternCrossed').checked,minMeasuredMove:Number($('scanMinMeasuredMove').value),minScenarioRR:Number($('scanMinScenarioRR').value)}}
mountVentureScanner({filters,openCharts:()=>tabs.find(b=>b.dataset.tab==='charts').click()});
const researchKey='asaf_research_sources_v1';let notes=[];
try{const data=JSON.parse(localStorage.getItem(researchKey)||'[]');notes=Array.isArray(data)?data.filter(n=>n&&typeof n.id==='string'&&typeof n.title==='string'&&typeof n.url==='string'&&typeof n.note==='string'&&typeof n.symbol==='string'&&typeof n.saved==='string').slice(0,100).filter(n=>{try{safeSourceUrl(n.url);return true}catch{return false}}):[]}catch{}
function saveNotes(){try{localStorage.setItem(researchKey,JSON.stringify(notes));return true}catch{$('researchStatus').textContent='האחסון אינו זמין. המקור נמצא בזיכרון הלשונית בלבד; ייצא גיבוי לפני יציאה.';return false}}
function renderNotes(){const host=$('researchRows');host.replaceChildren();const query=$('researchFilter').value.trim().toLowerCase(),visible=notes.filter(n=>(n.title+' '+n.symbol+' '+n.note).toLowerCase().includes(query));if(!visible.length){const p=document.createElement('p');p.className='empty-cell';p.textContent=notes.length?'אין מקורות התואמים לחיפוש.':'עדיין אין מקורות שמורים. הוסף קישור לכתבה או לדוח.';host.append(p)}for(const n of visible){const card=document.createElement('article');card.className='source-card';const tag=document.createElement('small');tag.textContent=(n.symbol||'מחקר כללי')+' · נוסף ידנית · '+new Date(n.saved).toLocaleString(document.documentElement.lang||'he');const link=document.createElement('a');link.href=safeSourceUrl(n.url);link.target='_blank';link.rel='noopener noreferrer';link.textContent=n.title;const source=document.createElement('small');source.textContent=new URL(n.url).hostname;const note=document.createElement('p');note.textContent=n.note;const remove=document.createElement('button');remove.type='button';remove.textContent='מחק מקור';remove.setAttribute('aria-label','מחק מקור · '+n.title+(n.symbol?' · '+n.symbol:''));remove.onclick=()=>{notes=notes.filter(x=>x.id!==n.id);saveNotes();renderNotes()};card.append(tag,link,source,note,remove);host.append(card)}}
$('researchForm').onsubmit=e=>{e.preventDefault();try{if(notes.length>=100)throw Error('מקסימום 100 מקורות; ייצא גיבוי ומחק מקורות ישנים');const title=$('researchTitle').value.trim();if(!title)throw Error('יש להזין כותרת');const url=safeSourceUrl($('researchUrl').value);notes.unshift({id:crypto.randomUUID(),title,symbol:$('researchSymbol').value.trim().toUpperCase().replace(/[^A-Z0-9:._-]/g,''),url,note:$('researchNote').value.trim(),saved:new Date().toISOString()});if(saveNotes())$('researchStatus').textContent='המקור נשמר בדפדפן. הקישור לא נסרק ולא נשלח ל-AI.';e.target.reset();renderNotes()}catch(err){$('researchStatus').textContent=err.message}};
$('researchFilter').oninput=renderNotes;$('researchExport').onclick=()=>download('asaf-research-backup.json','application/json',JSON.stringify({version:1,exportedAt:new Date().toISOString(),sources:notes},null,2));renderNotes();


function reloadResearch(){try{notes=JSON.parse(localStorage.getItem(researchKey)||'[]');renderNotes()}catch{$('researchStatus').textContent='לא ניתן לטעון את מקורות המחקר שנשמרו.'}}
window.addEventListener('asaf:personal-loaded',e=>{if(e.detail?.section==='research')reloadResearch()});
window.addEventListener('storage',e=>{if(e.key===researchKey)reloadResearch()});

// Reformat saved-card timestamps without changing stored notes or form drafts.
window.addEventListener('asaf:language',renderNotes);
