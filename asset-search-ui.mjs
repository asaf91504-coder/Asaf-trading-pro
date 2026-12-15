import {indexCatalogueMetadata} from './index-stock-catalogue.mjs';
import {searchAssets,resolveAssetQuery,assetKindLabel} from './asset-search.mjs';
import {setupDraftHref} from './setup-draft-link.mjs';
export function mountAssetSearch({host,open,canAuthorSetup=()=>false}){
 const dialog=document.createElement('dialog');dialog.className='asset-search-dialog';dialog.setAttribute('aria-labelledby','assetSearchTitle');// Inherit the selected interface direction, including changes while open.

 dialog.innerHTML='<div class="asset-search-heading"><h2 id="assetSearchTitle">חיפוש נכס</h2><button type="button" aria-label="סגור חיפוש">✕</button></div><form><label for="assetQuery">שם חברה, מטבע או סימול</label><input id="assetQuery" autocomplete="off" placeholder="Apple, AAPL, ביטקוין…"><label for="assetType">סוג נכס</label><select id="assetType"><option value="all">הכול</option><option value="stock">מניות וקרנות</option><option value="crypto">קריפטו</option><option value="bond">אג״ח</option></select><label for="assetGroup">רשימת מניות</label><select id="assetGroup"><option value="all">כל המניות והנכסים</option><option value="sp500">S&amp;P 500</option><option value="russell2000">Russell 2000</option></select><button type="submit">פתח סימול</button></form><p class="asset-search-note">רשימות S&amp;P 500 ו־Russell 2000 מבוססות על החזקות IVV ו־IWM. זמינות נתונים תלויה בספק ובהרשאות החשבון.</p><p id="assetSearchStatus" role="status"></p><div class="asset-search-results"></div><button type="button" class="asset-search-more">הצג עוד</button>';
 document.body.append(dialog);
 const input=dialog.querySelector('input'),type=dialog.querySelector('select'),results=dialog.querySelector('.asset-search-results'),status=dialog.querySelector('#assetSearchStatus');
 const group=dialog.querySelector('#assetGroup'),more=dialog.querySelector('.asset-search-more');
 let availableSymbols=null,visibleCount=24,availabilityAttempt=0;
 dialog.querySelector('.asset-search-note').append(' עדכון רשימות: '+indexCatalogueMetadata.sources.map(s=>s.asOf).filter((s,i,a)=>a.indexOf(s)===i).join(', ')+'.');
 const choose=symbol=>{if(symbol.startsWith('TASE:')){dialog.close();open(symbol);return}if(availableSymbols&&!symbol.startsWith('COINLORE:')&&!/^(BTC|ETH|SOL|XRP|DOGE)USD$/.test(symbol)&&!availableSymbols.includes(symbol.split(':').at(-1))){status.textContent='המניה '+symbol+' אינה מופעלת בחיבור. בחר מניה זמינה מהרשימה.';return}dialog.close();open(symbol)};
 function setupLink(symbol,exact=false){
  const href=setupDraftHref(symbol,canAuthorSetup());if(!href)return null;
  const link=document.createElement('a');link.href=href;link.className='asset-search-setup';
  const label='הוספת סטאפ ידני',localized=window.asafTranslate?.(label)??label;
  link.textContent=localized;link.setAttribute('aria-label',localized+' '+symbol);
  if(exact){const code=document.createElement('bdi');code.textContent=symbol;link.append(' · ',code);}
  link.onclick=e=>{if(!canAuthorSetup())e.preventDefault()};
  return link;
 }
 function render(){
  type.querySelector('[value="bond"]').textContent=assetKindLabel({type:'bond'},document.documentElement.lang);
  const matches=searchAssets(input.value,type.value,availableSymbols,{group:group.value,limit:10000}),visible=matches.slice(0,visibleCount);
  results.replaceChildren();more.hidden=matches.length<=visibleCount;
  status.textContent=matches.length?Math.min(visibleCount,matches.length)+' מתוך '+matches.length+' תוצאות בקטלוג':'אין התאמה ברשימה. אפשר לפתוח סימול מדויק באנגלית.';
  const exact=canAuthorSetup()&&type.value!=='crypto'?resolveAssetQuery(input.value,'stock'):null;
  // Authoring ideas does not require a data-provider match.
  if(exact&&!visible.some(a=>a.type==='stock'&&a.symbol.split(':').at(-1)===exact.split(':').at(-1))){
   const link=setupLink(exact,true);if(link)results.append(link);
  }
  for(const a of visible){
   const button=document.createElement('button');button.type='button';
   const symbol=document.createElement('strong');symbol.dir='ltr';symbol.textContent=a.symbol;
   const name=document.createElement('span');name.textContent=a.name;
   const kind=document.createElement('small');kind.textContent=assetKindLabel(a,document.documentElement.lang)+(a.exchange?' · '+a.exchange:'');
   button.append(symbol,name,kind);button.onclick=()=>choose(a.symbol);
   const link=a.type==='stock'?setupLink(a.symbol):null;
   if(link){const row=document.createElement('div');row.className='asset-search-owner-row';row.append(button,link);results.append(row)}else results.append(button);
  }
 }
 window.addEventListener('asaf:auth',()=>{if(dialog.open)render()});
 window.addEventListener('asaf:language',()=>{if(dialog.open)render()});
 const reset=()=>{visibleCount=24;render()};input.addEventListener('input',reset);type.addEventListener('change',reset);group.addEventListener('change',reset);more.onclick=()=>{visibleCount+=24;render()};dialog.querySelector('form').onsubmit=e=>{e.preventDefault();const symbol=resolveAssetQuery(input.value,type.value);if(symbol)choose(symbol);else status.textContent='בחר אחת מהתוצאות או הזן סימול מדויק התואם לסוג הנכס שבחרת.'};
 dialog.querySelector('.asset-search-heading button').onclick=()=>dialog.close();
 // Ignore availability from an older opening or one dismissed while loading.
 const trigger=document.createElement('button');trigger.type='button';trigger.className='asset-search-trigger';trigger.textContent='⌕ חיפוש מניות וקריפטו';trigger.setAttribute('aria-haspopup','dialog');host.prepend(trigger);trigger.onclick=async()=>{const attempt=++availabilityAttempt;reset();dialog.showModal();input.focus();try{const response=await fetch('/.netlify/functions/public-market',{cache:'no-store',signal:AbortSignal.timeout(8000)});const config=await response.json();if(attempt!==availabilityAttempt||!dialog.open)return;availableSymbols=response.ok&&config.enabled&&Array.isArray(config.symbols)?config.symbols:null;if(dialog.open)render()}catch{if(attempt!==availabilityAttempt||!dialog.open)return;availableSymbols=null;render();status.textContent='לא ניתן לבדוק זמינות כרגע. אפשר להזין סימול ולנסות לטעון.'}};dialog.addEventListener('close',()=>trigger.focus());return trigger;
}
