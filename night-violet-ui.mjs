import './terminal-ui.mjs';
import './display-polish.mjs';
import './beginner-guide.mjs';
import './interface-language-ui.mjs';

// This shell delegates to the existing workspace controls. Account, payment,
// conversation and market-data state continue to have one owner each.
const $=id=>document.getElementById(id);
const body=document.body,header=body.querySelector(':scope > header');
const tabs=document.querySelector('.tabs');
const wide=matchMedia('(min-width:901px)');
const paths={
 home:'m3 10 9-7 9 7v10H3Z M9 20v-7h6v7',
 search:'M20 20l-5-5 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
 spark:'m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z',
 bookmark:'M6 3h12v18l-6-4-6 4Z',
 layers:'m3 7 9-5 9 5-9 5Z M3 12l9 5 9-5 M3 17l9 5 9-5',
 chart:'M3 3v18h18 M6 16l5-6 4 3 6-8',
 candles:'M5 3v18 M2 7h6v8H2Z M12 2v20 M9 5h6v7H9Z M20 3v18 M17 10h6v6h-6Z',
 scan:'M8 3H3v5 M16 3h5v5 M21 16v5h-5 M8 21H3v-5 M7 14l3-4 4 2 3-5',
 news:'M4 3h16v18H4Z M8 7h8 M8 11h8 M8 15h8 M8 18h5',
 shield:'M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6Z M8 12l3 3 5-6',
 community:'M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M2 21v-3a6 6 0 0 1 12 0v3 M17 4a4 4 0 0 1 0 8 M18 15a5 5 0 0 1 4 5v1',
 journal:'M5 3h15v18H5Z M3 7h4 M3 12h4 M3 17h4 M10 8h6 M10 12h6',
 send:'m3 3 18 9-18 9 4-9Z M7 12h14',
 menu:'M4 6h16 M4 12h16 M4 18h16',
 close:'m6 6 12 12 M6 18 18 6'
};
function icon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');
 svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');
 svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
 svg.setAttribute('aria-hidden','true');svg.classList.add('nv-icon');
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[name]||paths.spark);svg.append(path);
 return svg;
}
function brand(){
 const a=document.createElement('a');a.className='brand nv-brand';a.href='/?tab=overview';a.setAttribute('aria-label','ASAF Trading Pro, דף הבית');
 const mark=document.createElementNS('http://www.w3.org/2000/svg','svg');mark.setAttribute('viewBox','0 0 36 36');mark.setAttribute('aria-hidden','true');mark.classList.add('nv-brand-mark');
 const left=document.createElementNS(mark.namespaceURI,'path');left.setAttribute('d','M3 29 16 5a2.3 2.3 0 0 1 4 0l13 24a2 2 0 0 1-3.5 2L18 10 6.5 31A2 2 0 0 1 3 29Z');
 const detail=document.createElementNS(mark.namespaceURI,'path');detail.setAttribute('d','m14 27 4-7 4 7-4 6Z');mark.append(left,detail);
 const name=document.createElement('span');name.translate=false;name.textContent='ASAF PRO';a.append(mark,name);return a;
}
const oldBrand=header.querySelector('.brand');oldBrand.replaceWith(brand());
const sidebar=document.createElement('aside');sidebar.id='nvSidebar';sidebar.className='nv-sidebar';sidebar.setAttribute('aria-label','ניווט ראשי');
const close=document.createElement('button');close.type='button';close.className='nv-sidebar-close';close.setAttribute('aria-label','סגירת תפריט');close.append(icon('close'));
sidebar.append(brand(),close);
const nav=document.createElement('nav');nav.className='nv-nav-main';nav.setAttribute('aria-label','ניווט ראשי');sidebar.append(nav);
nav.append(tabs);
tabs.setAttribute('aria-orientation','vertical');
const tabIcons={overview:'home',charts:'chart',scanner:'search',chat:'spark',watch:'bookmark',news:'news',risk:'shield',community:'community'};
for(const tab of tabs.querySelectorAll('[data-tab]')){
 const label=document.createElement('span');label.append(...tab.childNodes);tab.replaceChildren(icon(tabIcons[tab.dataset.tab]),label);
 // The existing tab controller owns activation, URL and aria-selected state.
 tab.addEventListener('keydown',event=>{
  if(!['ArrowDown','ArrowUp'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey)return;
  event.preventDefault();
  const items=[...tabs.querySelectorAll('[data-tab]')],index=items.indexOf(tab);
  const next=items[(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length];next.click();next.focus();
 });
}
const journal=tabs.querySelector('#journalLink'),journalLabel=document.createElement('span');journalLabel.append(...journal.childNodes);journal.replaceChildren(icon('journal'),journalLabel);
const setupLink=document.querySelector('.workspace-setups-link');setupLink.querySelector('svg')?.replaceWith(icon('layers'));nav.append(setupLink);
const sidebarFoot=document.createElement('div');sidebarFoot.className='nv-sidebar-foot';sidebar.append(sidebarFoot);
// Service diagnostics belong in help instead of preceding every customer task.
document.querySelector('.terminal-global-tools').append(document.querySelector('.connection-strip'));
// Keep the single language control visible in the header at every screen size.
for(const selector of ['.display-settings','.terminal-global-tools','#beginnerGuide']){
 const control=document.querySelector(selector);if(control)sidebarFoot.append(control);
}
const subscription=document.createElement('a');subscription.href='/subscription.html';subscription.className='nv-subscription';subscription.textContent='ניהול המנוי';sidebarFoot.append(subscription);
header.before(sidebar);
header.querySelector('.terminal-account-button')?.classList.add('nv-header-account');
const menu=document.createElement('button');menu.type='button';menu.className='nv-menu-toggle';menu.setAttribute('aria-controls',sidebar.id);menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','פתיחת תפריט');menu.append(icon('menu'));header.append(menu);
const scrim=document.createElement('button');scrim.className='nv-menu-scrim';scrim.type='button';scrim.tabIndex=-1;scrim.setAttribute('aria-label','סגירת תפריט');scrim.hidden=true;body.append(scrim);
function closeMenu(restoreFocus=false){
 body.classList.remove('nv-menu-open');menu.setAttribute('aria-expanded','false');scrim.hidden=true;
 sidebar.inert=!wide.matches;if(!wide.matches)sidebar.setAttribute('aria-hidden','true');
 if(restoreFocus)menu.focus();
}
function openMenu(){
 sidebar.inert=false;sidebar.removeAttribute('aria-hidden');body.classList.add('nv-menu-open');menu.setAttribute('aria-expanded','true');scrim.hidden=false;requestAnimationFrame(()=>close.focus());
}
menu.onclick=()=>body.classList.contains('nv-menu-open')?closeMenu(true):openMenu();
close.onclick=()=>closeMenu(true);scrim.onclick=()=>closeMenu(true);
function responsive(){
 closeMenu();if(wide.matches){sidebar.inert=false;sidebar.removeAttribute('aria-hidden');}
}
wide.addEventListener('change',responsive);responsive();
// Reveal the drawer before the existing help-shortcut handler opens its details.
document.addEventListener('keydown',event=>{
 if(event.key!=='?'||wide.matches||event.ctrlKey||event.metaKey||event.altKey||document.querySelector('dialog[open]')||document.documentElement.dataset.disableShortcuts==='true'||event.target.closest('input,textarea,select,[contenteditable="true"]'))return;
 openMenu();
},true);
document.addEventListener('keydown',event=>{
 if(!body.classList.contains('nv-menu-open')||wide.matches||document.querySelector('dialog[open]'))return;
 if(event.key==='Escape'){event.preventDefault();closeMenu(true);return;}
 if(event.key!=='Tab')return;
 const focusable=[...sidebar.querySelectorAll('a[href],button,select,summary,input,[tabindex="0"]')].filter(el=>el.tabIndex>=0&&el.getClientRects().length&&!el.disabled);
 const first=focusable[0],last=focusable.at(-1);
 if(!sidebar.contains(document.activeElement)){event.preventDefault();(event.shiftKey?last:first)?.focus();}
 else if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
 else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
});
sidebar.addEventListener('click',event=>{
 const control=event.target.closest('[data-tab]');
 if(control&&!wide.matches){closeMenu();requestAnimationFrame(()=>$(control.dataset.tab)?.focus({preventScroll:true}));}
});
for(const section of document.querySelectorAll('[data-workspace-panel]'))section.tabIndex=-1;

// Keep the same asset-search dialog reachable from home and every workspace tab.
const search=document.querySelector('.workspace-asset-search');
const hero=document.querySelector('.nv-hero');
const searchTrigger=search.querySelector('.asset-search-trigger');
searchTrigger.replaceChildren(icon('search'),document.createTextNode('חיפוש מניה או חברה'));
const mobile=document.createElement('nav');mobile.className='nv-mobile-nav';mobile.setAttribute('aria-label','ניווט מהיר');
for(const [tab,label,name] of [['overview','בית','home'],['scanner','סורק מניות','search'],['chat','ASAF AI','spark'],['setups','סטאפים מאושרים','layers'],['watch','מעקב','bookmark']]){
 const item=document.createElement(tab==='setups'?'a':'button');item.className='nv-mobile-item';item.dataset.nvDestination=tab;
 if(tab==='setups')item.href='/setups.html';else{item.type='button';item.onclick=()=>activate(tab,{focus:true});}
 const text=document.createElement('span');text.textContent=label;item.append(icon(name),text);mobile.append(item);
}
body.append(mobile);
function activate(tab,{focus=false}={}){
 const control=document.querySelector('.tabs [data-tab="'+tab+'"]');if(!control)return;
 control.click();closeMenu();
 if(focus)requestAnimationFrame(()=>{const panel=$(tab);panel?.focus({preventScroll:true});panel?.scrollIntoView({block:'start',behavior:'instant'});});
}
for(const el of document.querySelectorAll('[data-nv-icon]'))el.prepend(icon(el.dataset.nvIcon));
for(const button of document.querySelectorAll('[data-nv-tab]'))button.addEventListener('click',()=>activate(button.dataset.nvTab,{focus:true}));
function draft(text){
 const input=$('chatInput');
 if(text&&input.value.trim()&&input.value.trim()!==text&&!window.confirm('להחליף את הטיוטה בבקשה שנבחרה?'))return false;
 activate('chat');if(text){input.value=text;input.dispatchEvent(new Event('input'));}
 requestAnimationFrame(()=>{input.focus();input.scrollIntoView({block:'center',behavior:'instant'});});return true;
}
// Keep the selected asset explicit without an automatic provider request.
function chartLoadLabel(){
 const symbol=$('symbol').value.trim().toUpperCase();
 $('loadChart').textContent=(window.asafTranslate?.('טען גרף')||'טען גרף')+(symbol?' · '+symbol:'');
}
for(const event of ['asaf:chart-actions','asaf:dataset-cleared','asaf:tab'])window.addEventListener(event,chartLoadLabel);
$('symbol').addEventListener('input',chartLoadLabel);window.addEventListener('asaf:language',chartLoadLabel);chartLoadLabel();
// Three starting points keep the composer prominent. Suggestions still only
// fill drafts, and the existing conversation-start rule hides the whole group.
const prompts=document.querySelector('.conversation-prompts');
if(prompts){const extra=document.createElement('details'),summary=document.createElement('summary'),items=document.createElement('div');extra.className='conversation-more-prompts';summary.textContent='עוד רעיונות לשאלה';items.className='conversation-extra-prompts';extra.append(summary,items);for(const button of [...prompts.querySelectorAll('button')].slice(3))items.append(button);prompts.after(extra);}
// Before the first question, place the real composer near the introduction.
// Once a user message exists, return it below the conversation. Move the same
// form, preserving the draft, event handlers and existing credit confirmation.
function positionComposer(){
 const chat=$('chat'),form=$('chatForm'),started=!!$('chatLog').querySelector('.bubble.user');
 const target=started?chat.querySelector('.terminal-ai-advanced'):chat.querySelector('.conversation-intro')?.nextElementSibling;
 if(target&&target!==form&&form.nextElementSibling!==target)target.before(form);
}
new MutationObserver(positionComposer).observe($('chatLog'),{childList:true,subtree:true});positionComposer();
for(const prompt of document.querySelectorAll('[data-nv-prompt]'))prompt.onclick=()=>draft(window.asafTranslate?.(prompt.dataset.nvPrompt)||prompt.dataset.nvPrompt);
$('nvDraftForm').onsubmit=event=>{event.preventDefault();const text=$('nvDraft').value.trim();if(draft(text))$('nvDraft').value='';};

// Mirror only existing watchlist text. Opening home never buys/fetches market
// data or invents preview prices, charts, opportunities or account balances.
function renderWatch(){
 const host=$('nvWatchList');host.replaceChildren();
 const rows=[...document.querySelectorAll('.terminal-watch-list .terminal-watch-row')].slice(0,3);
 $('nvWatchEmpty').hidden=rows.length>0;host.hidden=!rows.length;
 for(const original of rows){
  const row=document.createElement('button');row.type='button';row.className='nv-watch-row';row.append(icon('bookmark'));
  for(const child of original.children)row.append(child.cloneNode(true));
  row.setAttribute('aria-label',original.getAttribute('aria-label')||'');row.onclick=()=>original.click();host.append(row);
 }
}
const originalWatch=document.querySelector('.terminal-watch-list');
new MutationObserver(renderWatch).observe(originalWatch,{childList:true,subtree:true,characterData:true});renderWatch();
function sync(){
 const current=document.querySelector('.tabs [data-tab].active')?.dataset.tab||'overview';
 for(const item of mobile.querySelectorAll('[data-nv-destination]')){
  if(item.dataset.nvDestination===current)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');
 }
 // One live search control, moved rather than duplicated with a second dialog.
 const host=current==='overview'?hero:document.querySelector('.terminal-stage');
 if(current==='overview'){if(search.parentElement!==host)host.append(search);}
 else if(search.parentElement!==host.parentElement||search.nextElementSibling!==host)host.before(search);
}
window.addEventListener('asaf:tab',()=>{sync();closeMenu();});
window.addEventListener('asaf:language',()=>{renderWatch();sync();});
// Avoid a bottom dock competing with the iPhone keyboard. The native composer
// remains in document flow and Safari handles bringing the input into view.
document.addEventListener('focusin',event=>{if(event.target.matches('input,textarea,select'))body.classList.add('nv-keyboard-open');});
document.addEventListener('focusout',()=>requestAnimationFrame(()=>{if(!document.activeElement?.matches('input,textarea,select'))body.classList.remove('nv-keyboard-open');}));
body.classList.add('nv-app');sync();window.dispatchEvent(new Event('asaf:layout'));
// Reveal only the completed Night Violet shell; retain its styled recovery
// screen if a dependency fails rather than exposing the legacy markup.
body.dataset.nvState='ready';$('nvStartup')?.remove();
