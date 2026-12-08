// Called only for a user-activated information-page return link. Ordinary visits
// remain idle; an expired/missing cache never falls back to the market provider.
export function resumeWorkspaceChart({url,auth,listen,unlisten,replace,load,report,isCurrent=()=>true}){
 const selected=new URL(url);
 if(selected.searchParams.get('resumeChart')!=='1'||selected.searchParams.get('tab')!=='charts'||!/^[A-Z0-9][A-Z0-9:._-]{0,29}$/.test(selected.searchParams.get('symbol')||''))return;
 selected.searchParams.delete('resumeChart');replace(selected);
 let started=false;
 const resume=()=>{
  if(started||!auth.checkAvailable)return;
  started=true;unlisten(resume);
  if(!auth.authenticated||!isCurrent())return;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  void load({fromChat:true,cachedOnly:true,signal:controller.signal,isCurrent}).catch(report).finally(()=>clearTimeout(timer));
 };
 listen(resume);resume();
}
