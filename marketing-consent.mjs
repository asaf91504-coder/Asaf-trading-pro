import config from './marketing-config.mjs';
import {CONSENT_KEY,configKey,consentRecord,storedConsent,advertisingCookieNames,canLoadMarketing} from './marketing-consent-core.mjs';
import {enableMarketing,revokeMarketing} from './marketing-tags.mjs';
import {marketingCopy} from './marketing-consent-copy.mjs';

let storage;try{storage=window.localStorage}catch{}
const configured=!!configKey(config);
const gpc=()=>navigator.globalPrivacyControl===true;
let choice=gpc()?'deny':storedConsent(storage,config),loaded=false,opened=false,returnFocus=null;
const settingsLinks=[...document.querySelectorAll('[data-marketing-settings]')];
const panel=document.createElement('section');
panel.className='asaf-cookie-panel';panel.hidden=true;panel.translate=false;
panel.setAttribute('role','region');panel.setAttribute('aria-labelledby','asaf-cookie-heading');
panel.innerHTML='<h2 id="asaf-cookie-heading" tabindex="-1"></h2><p data-cookie-purpose></p><p data-cookie-status hidden></p><div class="asaf-cookie-buttons"><button type="button" data-cookie-reject></button><button type="button" data-cookie-accept></button></div><div class="asaf-cookie-links"><a href="/data-privacy.html#marketing-privacy"></a><button type="button" data-cookie-close></button></div>';
document.body.append(panel);
const get=selector=>panel.querySelector(selector);
function render(){
 const lang=document.documentElement.lang||'he';
 const c=marketingCopy(lang),dir=['he','ar'].includes(lang)?'rtl':'ltr';
 panel.lang=lang;panel.dir=dir;
 get('h2').textContent=c[1];get('[data-cookie-purpose]').textContent=c[2];
 const status=get('[data-cookie-status]');status.hidden=configured&&!gpc();status.textContent=gpc()?c[7]:c[6];
 get('[data-cookie-reject]').textContent=c[3];get('[data-cookie-accept]').textContent=c[4];
 get('[data-cookie-accept]').disabled=!configured||gpc();
 get('a').textContent=c[5];get('[data-cookie-close]').textContent=c[8];
 get('[data-cookie-close]').hidden=!opened;panel.hidden=!opened&&(!configured||choice!==null||gpc());
 for(const link of settingsLinks){link.translate=false;link.textContent=c[0];}
}
function clearAdvertisingCookies(){
 for(const name of advertisingCookieNames(document.cookie)){
  const expiration='; Max-Age=0; Secure; SameSite=Lax';
  for(const path of ['/','/guide','/guide/']){
   document.cookie=name+'=; Path='+path+expiration;
   if(['asafpro.com','www.asafpro.com'].includes(location.hostname)){
    document.cookie=name+'=; Path='+path+'; Domain=asafpro.com'+expiration;
   }
  }
 }
}
function maybeLoad(){
 if(!loaded&&canLoadMarketing({config,choice,location,gpc:gpc()}))loaded=enableMarketing(window,document,config,choice);
}
function stop(){
 if(loaded)revokeMarketing(window);
 clearAdvertisingCookies();
 // A loaded vendor runtime cannot reliably be unloaded; reload after saving
 // denial so no advertising scripts are injected on the new document.
 if(loaded)location.reload();
}
function closePanel(){opened=false;render();returnFocus?.focus();returnFocus=null}
function save(next){
 choice=(next==='allow'&&configured&&!gpc())?'allow':'deny';
 try{storage?.setItem(CONSENT_KEY,JSON.stringify(consentRecord(choice,config)))}catch{}
 closePanel();
 if(choice==='deny')stop();else maybeLoad();
}
for(const link of settingsLinks)link.addEventListener('click',event=>{
 event.preventDefault();returnFocus=link;opened=true;render();get('h2').focus();
});
get('[data-cookie-accept]').addEventListener('click',()=>save('allow'));
get('[data-cookie-reject]').addEventListener('click',()=>save('deny'));
get('[data-cookie-close]').addEventListener('click',closePanel);
panel.addEventListener('keydown',event=>{if(event.key==='Escape'&&opened)closePanel()});
window.addEventListener('asaf:language',render);
function recheck(){
 const current=gpc()?'deny':storedConsent(storage,config);
 if(current===choice)return;
 choice=current;render();if(current!=='allow')stop();else maybeLoad();
}
window.addEventListener('storage',event=>{if(event.key===CONSENT_KEY||event.key===null)recheck()});
window.addEventListener('pageshow',recheck);
window.addEventListener('focus',recheck);
render();maybeLoad();
