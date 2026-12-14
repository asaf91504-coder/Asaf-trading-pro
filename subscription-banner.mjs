import {ownerCreditCopy} from './owner-credit-copy.mjs';
import {authState} from './auth-ui.mjs';
const banner=document.createElement('aside');banner.className='subscription-banner';banner.hidden=true;banner.setAttribute('aria-label','מצב המנוי');
const text=document.createElement('span'),link=document.createElement('a');link.href='/subscription.html';link.textContent='ניהול המנוי';banner.append(text,link);document.querySelector('header')?.after(banner);
let revision=0,lastBilling=null;
function render(){if(!lastBilling)return;const d=lastBilling;if(d.ownerUnlimited){text.textContent=ownerCreditCopy(document.documentElement.lang,'unlimited');return;}text.textContent=d.status==='trial'?'תקופת הניסיון שלך פעילה עד · '+new Intl.DateTimeFormat(document.documentElement.lang,{dateStyle:'medium'}).format(new Date(d.trialEndsAt)):d.status==='paid'?'המנוי שלך פעיל.':'תקופת הניסיון הסתיימה. בחר מסלול להמשך השימוש.';if(d.credits)text.textContent+=` · ${d.credits.remaining}/${d.credits.limit} קרדיטים`;}
window.addEventListener('asaf:language',render);
async function refresh(){
 const current=++revision,member=authState.memberId;lastBilling=null;banner.hidden=true;if(!authState.authenticated||!member)return;
 try{
  let r=await fetch('/.netlify/functions/billing',{cache:'no-store',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error();let d=await r.json();
  if(current!==revision||member!==authState.memberId||!d.ready)return;
  if(d.status==='not_started'){r=await fetch('/.netlify/functions/billing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'start-trial'}),signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error();d=await r.json();}
  if(current!==revision||member!==authState.memberId)return;
  lastBilling=d;render();
  banner.hidden=false;
 }catch{if(current===revision){text.textContent='לא ניתן לבדוק את המנוי כרגע. נסה שוב.';banner.hidden=false;}}
}
window.addEventListener('asaf:auth',refresh);window.addEventListener('asaf:credits',refresh);refresh();
