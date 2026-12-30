import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';

const scope=new AsyncLocalStorage();
export function replay(){const trace=scope.getStore();if(trace)trace.retry=true}
export async function stage(name,run){
 const trace=scope.getStore();
 if(!trace)return run();
 const start=performance.now();
 let status='failed';
 try{
  const result=await run();
  status=result?.status>=400?'failed':'ok';
  return result;
 }finally{
  trace.stages.push({name,status,ms:Math.round(performance.now()-start)});
 }
}

export function observe(request,run,write=console.info){
 const trace={event:'chat_request',id:randomUUID(),retry:false,stages:[]};
 return scope.run(trace,async()=>{
  const start=performance.now();
  let outcome='exception',reason=null,status=500;
  try{
   const response=await run();
   status=response.status;
   let data;
   try{data=await response.clone().json()}catch{}
   reason=/^[a-z][a-z0-9_]{1,63}$/.test(data?.code)?data.code:null;
   outcome=trace.retry?'replay':status===428?'approval_required':
    status===429?'limited':status===504?'timeout':!response.ok?'failed':
    data?.modelUnavailable?'fallback':data?.answerMode==='calculated'?'calculated':
    data?.webSearch?.status==='available'?'searched':'ok';
   return response;
  }finally{
   try{write(JSON.stringify({...trace,status,reason,outcome:request.signal?.aborted?'cancelled':outcome,
    ms:Math.round(performance.now()-start)}))}catch{}
  }
 });
}
