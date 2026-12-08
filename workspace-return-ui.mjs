import {workspaceReturnPath,workspaceInfoPage} from './workspace-return.mjs';
const current=new URL(location.href),workspace=!!document.getElementById('overview');
if(workspace){
 let rasterReady=false;
 window.addEventListener('asaf:provider-image-ready',()=>{rasterReady=true});
 window.addEventListener('asaf:dataset-cleared',()=>{rasterReady=false});
 // Resolve on activation so changing the selected asset or tab stays reflected.
 function prepare(event){const link=event.target.closest('a[href]');if(!link)return;const target=new URL(link.href,location.origin);if(target.origin!==location.origin||!workspaceInfoPage(target.pathname))return;let path=workspaceReturnPath(location.href,location.origin);if(path){if(rasterReady&&document.getElementById('marketInterval')?.value==='1day'&&new URL(location.href).searchParams.get('tab')==='charts'){const saved=new URL(path,location.origin);saved.searchParams.set('resumeChart','1');path=saved.pathname+saved.search;}target.searchParams.set('returnTo',path);link.href=target.href}}
 document.addEventListener('click',prepare,true);document.addEventListener('auxclick',prepare,true);
}else if(workspaceInfoPage(current.pathname)){
 const path=workspaceReturnPath(current.searchParams.get('returnTo')||document.referrer,location.origin);
 if(path)for(const link of document.querySelectorAll('nav a[href="/"]')){
  link.href=path;
  // Native back restores the loaded graph and scroll position through bfcache.
  // The ordinary href still restores selection in a fresh tab or without history.
  link.addEventListener('click',event=>{
   if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||history.length<2)return;
   const backPath=new URL(path,location.origin);backPath.searchParams.delete('resumeChart');
   if(workspaceReturnPath(document.referrer,location.origin)!==backPath.pathname+backPath.search)return;
   // A fresh navigation carries the cache-only restore request if bfcache is
   // unavailable. Do not discard it by returning to the older unmarked URL.
   if(new URL(path,location.origin).searchParams.get('resumeChart')==='1')return;
   event.preventDefault();history.back();
  });
 }
}
