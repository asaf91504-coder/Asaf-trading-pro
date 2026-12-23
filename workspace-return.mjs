import {legacyCommunityPath} from './legacy-community-route.mjs';
const tabs=new Set(['overview','charts','scanner','news','chat','risk','watch']);
export function workspaceReturnPath(value,origin){
 try{
  const url=new URL(value,origin);
  if(url.origin!==origin)return null;
  if(legacyCommunityPath(url.pathname))return '/?tab=overview';
  if(!['/','/index.html'].includes(url.pathname))return null;
  const requestedTab=url.searchParams.get('tab')||'overview',tab=requestedTab==='community'?'overview':requestedTab,symbol=url.searchParams.get('symbol');
  if(!tabs.has(tab)||symbol&&!/^[A-Z0-9][A-Z0-9:._-]{0,29}$/.test(symbol))return null;
  const params=new URLSearchParams({tab});if(symbol)params.set('symbol',symbol);
  if(tab==='charts'&&symbol&&url.searchParams.get('resumeChart')==='1')params.set('resumeChart','1');
  return '/?'+params;
 }catch{return null}
}
export const workspaceInfoPage=path=>/^\/(?:help|data-privacy|terms|accessibility)(?:\.html)?\/?$/.test(path);
