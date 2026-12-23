import {authState} from './auth-ui.mjs';
import {dashboardCopy,dashboardFields} from './owner-dashboard-copy.mjs';
const host=document.getElementById('adminActions');
if(host){
 const section=document.createElement('section'),title=document.createElement('h3'),button=document.createElement('button'),status=document.createElement('p'),grid=document.createElement('div'),note=document.createElement('p');
 section.className='panel';section.id='ownerDashboard';section.hidden=true;
 button.type='button';status.setAttribute('role','status');grid.className='chart-metrics';note.className='muted';
 section.append(title,button,status,grid,note);host.prepend(section);
 let revision=0,owner=null,data=null,mode='idle';
 function render(){
  const c=dashboardCopy(document.documentElement.lang);
  title.textContent=c[0];button.textContent=c[1];button.disabled=mode==='loading';note.textContent=c[20];
  status.textContent=mode==='loading'?c[2]:mode==='error'?c[3]:data?c[21]+': '+new Date(data.asOf).toLocaleString(document.documentElement.lang,{timeZone:'Asia/Jerusalem'}):'';
  grid.replaceChildren();
  if(data)dashboardFields.forEach((key,i)=>{const card=document.createElement('div'),label=document.createElement('small'),value=document.createElement('strong');card.className='metric';label.textContent=c[i+4];value.textContent=Number(data[key]).toLocaleString(document.documentElement.lang);card.append(label,value);grid.append(card)});
 }
 async function refreshOwner(){
  const member=authState.authenticated?authState.memberId:null,rev=++revision;
  owner=null;data=null;mode='idle';section.hidden=true;render();
  if(!member)return;
  try{const r=await fetch('/.netlify/functions/account',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(6000)}),info=await r.json();
   if(rev===revision&&authState.authenticated&&authState.memberId===member&&r.ok&&info.owner===true&&info.memberId===member){owner=member;section.hidden=false;render();}
  }catch{}
 }
 button.onclick=async()=>{
  if(!owner||owner!==authState.memberId||!authState.authenticated||mode==='loading')return;
  const rev=revision,member=owner;data=null;mode='loading';render();
  try{
   const r=await fetch('/.netlify/functions/owner-dashboard',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(25000)}),result=await r.json();
   if(rev!==revision||!authState.authenticated||member!==authState.memberId)return;
   if(!r.ok||!dashboardFields.every(key=>Number.isSafeInteger(result[key])&&result[key]>=0)||!Number.isFinite(Date.parse(result.asOf)))throw Error();
   data=result;mode='idle';render();
  }catch{if(rev===revision){data=null;mode='error';render();}}
 };
 window.addEventListener('asaf:auth',refreshOwner);window.addEventListener('asaf:logout',refreshOwner);window.addEventListener('asaf:language',render);render();refreshOwner();
}
