import {authState} from './auth-ui.mjs';
import {PLANS} from './server/plans.mjs';
const host=document.getElementById('promotionAdmin');
if(host){
 const $=id=>document.getElementById(id),he=()=>document.documentElement.lang.startsWith('he'),text=(a,b)=>he()?a:b;
 let generation=0,owner=null,busy=false,entries=[];
 const local=time=>new Date(time-new Date(time).getTimezoneOffset()*60000).toISOString().slice(0,16);
 $('promotionStarts').value=local(Date.now());$('promotionExpires').value=local(Date.now()+30*86400000);
 async function request(body){const r=await fetch('/.netlify/functions/promotion-admin',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)}),data=await r.json();if(!r.ok)throw Error(data.error||text('לא ניתן להשלים את הפעולה.','Unable to complete this action.'));return data;}
 function preview(){
  const percent=Number($('promotionPercent').value),ids=$('promotionPlan').value==='all'?Object.keys(PLANS):[$('promotionPlan').value];
  $('promotionPreview').textContent=ids.map(id=>`${id}: $${(Math.round(PLANS[id].price*(100-percent))/100).toFixed(2)} ${text('בחודש הראשון, ואז','first month, then')} $${PLANS[id].price.toFixed(2)}`).join(' · ')+text(' לחודש מהחודש השני.',' per month from month two.');
 }
 function render(){
  const list=$('promotionList');list.replaceChildren();
  if(!entries.length){list.textContent=text('עדיין לא יצרת קודי הנחה.','No discount codes created yet.');return;}
  for(const p of entries){
   const row=document.createElement('article'),title=document.createElement('strong'),details=document.createElement('p'),button=document.createElement('button');row.className='promotion-row';
   title.textContent=`${p.code} · ${p.planId} · ${p.discountPercent}%`;
   const state=!p.synced?text('הסנכרון לא הושלם','Sync incomplete'):Date.parse(p.expiresAt)<=Date.now()?text('פג תוקף','Expired'):!p.enabled?text('כבוי','Disabled'):Date.parse(p.startsAt)>Date.now()?text('מתוזמן','Scheduled'):text('פעיל','Active');
   details.textContent=`$${p.monthlyPrice.toFixed(2)} ${text('בחודש הראשון, ואז','first month, then')} $${p.regularPrice?.toFixed(2)} / ${text('חודש','month')} · ${state} · ${text('עד','until')} ${new Date(p.expiresAt).toLocaleString(document.documentElement.lang)}`;
   button.type='button';button.disabled=busy||Date.parse(p.expiresAt)<=Date.now();button.textContent=!p.synced?text('השלם סנכרון','Resume sync'):p.enabled?text('כבה קוד','Disable code'):text('הפעל קוד','Enable code');
   button.onclick=()=>perform(!p.synced?{action:'create',code:p.code,planId:p.planId,discountPercent:p.discountPercent,startsAt:p.startsAt,expiresAt:p.expiresAt}:{action:'toggle',code:p.code,planId:p.planId,enabled:!p.enabled});row.append(title,details,button);list.append(row);
  }
 }
 async function perform(body){
  if(busy||!owner||owner!==authState.memberId)return;
  const current=generation,member=owner;busy=true;for(const node of $('promotionForm').elements)node.disabled=true;render();$('promotionMessage').textContent=text('מסנכרן עם PayPal…','Syncing with PayPal…');
  try{
   const ids=body.planId==='all'?Object.keys(PLANS):[body.planId];
   for(const planId of ids){
    if(current!==generation||member!==authState.memberId)return;
    const data=await request({...body,planId});if(current!==generation||member!==authState.memberId)return;entries=data.promotions;render();
   }
   $('promotionMessage').textContent=text('נשמר וסונכרן עם PayPal.','Saved and synced with PayPal.');
  }catch(e){
   if(current===generation){$('promotionMessage').textContent=e.message;try{const data=await request({action:'list'});if(current===generation){entries=data.promotions;render();}}catch{}}
  }finally{busy=false;for(const node of $('promotionForm').elements)node.disabled=false;render();}
 }
 $('promotionForm').onsubmit=e=>{e.preventDefault();if(!$('promotionForm').reportValidity())return;perform({action:'create',code:$('promotionCode').value.trim(),discountPercent:Number($('promotionPercent').value),planId:$('promotionPlan').value,startsAt:new Date($('promotionStarts').value).toISOString(),expiresAt:new Date($('promotionExpires').value).toISOString()});};
 $('promotionPercent').addEventListener('input',preview);$('promotionPlan').addEventListener('change',preview);
 async function refresh(){
  const current=++generation,member=authState.authenticated?authState.memberId:null;host.hidden=true;owner=null;entries=[];render();if(!member)return;
  try{const response=await fetch('/.netlify/functions/account',{cache:'no-store',credentials:'same-origin'}),account=await response.json();if(current!==generation||member!==authState.memberId||!response.ok||account.owner!==true||account.memberId!==member)return;const data=await request({action:'list'});if(current!==generation||member!==authState.memberId)return;owner=member;entries=data.promotions;host.hidden=false;$('promotionMessage').textContent=data.ready?'':text('חיבור התשלום עדיין אינו מוכן ליצירת הנחות.','Payment setup is not ready for discount creation.');render();}catch{}
 }
 $('promotionRefresh').onclick=refresh;window.addEventListener('asaf:auth',refresh);window.addEventListener('asaf:language',()=>{preview();render();});preview();refresh();
}
