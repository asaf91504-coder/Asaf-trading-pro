import {createHash,randomUUID} from 'node:crypto';
import {isChatOwner} from './owner-chat.mjs';
import {creditsEnabled,CREDIT_USD_CEILING} from './plans.mjs';
import {reserveCredits} from './credits.mjs';
import {claimChatRequest,finishChatRequest,validChatRequestId,chatRequestFingerprint} from './chat-requests.mjs';
import {command,storageKey} from './storage.mjs';

export const TOOL_CREDITS=Object.freeze({scanner:2,chart:1});
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const reservationId=(kind,id)=>{const h=createHash('sha256').update('tool:'+kind+':'+id).digest('hex');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20,32)}`};
const unlock="if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end;return 0";
// One scan can read many pages, but pays once. Bind its filters, forbid
// overlapping symbols, and expire the operation after one hour. Never trust
// a client-provided charged flag or reuse a receipt for another account/tool.
export async function runCreditTool({kind,member,body,env=process.env,run=command,now=Date.now()},execute){
 if(!Object.hasOwn(TOOL_CREDITS,kind))throw Error('Unknown credit tool');
 if(!creditsEnabled(env)||isChatOwner(member,env))return execute();
 if(!validChatRequestId(body.requestId)||kind==='scanner'&&!validChatRequestId(body.scanId))return json({code:'tool_request_id_required',error:'יש לרענן את העמוד לפני הפעלת הכלי.'},400);
 let claim,ticket,sessionKey,lockKey,token,session,keepLock=false,settled=false;
 try{
  claim=await claimChatRequest(member.id,{...body,tool:kind},{env,run,now});
  if(claim.response)return claim.response;
  if(kind==='scanner'){
   sessionKey=storageKey('tool-scan:'+createHash('sha256').update(member.id).digest('hex')+':'+body.scanId,env);lockKey=sessionKey+':lock';token=randomUUID();
   if(await run(['SET',lockKey,token,'NX','EX','3600'],{env})!=='OK')return await finishChatRequest(claim,json({code:'scan_processing',error:'הסריקה עדיין בעיבוד. אין חיוב נוסף.'},409),{env,run,now});
   const saved=await run(['GET',sessionKey],{env});session=saved?JSON.parse(saved):null;
   const {symbols,requestId,scanId,...selection}=body;
   const fingerprint=chatRequestFingerprint(selection);
   if(session&&(session.fingerprint!==fingerprint||session.expiresAt<=now||symbols.some(s=>session.seen.includes(s))))return await finishChatRequest(claim,json({code:'scan_operation_conflict',error:'הסריקה השתנתה או הסתיימה. הפעל סריקה חדשה.'},409),{env,run,now});
   session||={fingerprint,expiresAt:now+3600000,seen:[],paid:false};
   if(session.seen.length+symbols.length>10000)return await finishChatRequest(claim,json({code:'scan_operation_limit',error:'הסריקה הגיעה למגבלת המניות.'},400),{env,run,now});
  }
  if(!session?.paid){
   // Fixed product prices, independent of the AI provider's cost ceiling.
   try{ticket=await reserveCredits(member.id,TOOL_CREDITS[kind]*CREDIT_USD_CEILING,{env,run,now,requestId:reservationId(kind,kind==='scanner'?body.scanId:body.requestId)})}
   catch(e){if(e.status!==402){keepLock=true;throw e}return await finishChatRequest(claim,json({code:'credits_exhausted',error:e.message,credits:{charged:0}},402),{env,run,now})}
  }
  const response=await execute(),data=await response.json();
  const delivered=response.ok&&(kind!=='scanner'||Array.isArray(data.records)&&data.records.length>0);
  if(!delivered&&ticket){await ticket.refund();ticket=null;}
  if(session&&delivered){
   session={...session,paid:true,seen:[...session.seen,...body.symbols]};
   // Once work has succeeded, an uncertain commit must never refund a
   // potentially delivered result or permit another reservation in this scan.
   keepLock=true;
   await run(['SET',sessionKey,JSON.stringify(session),'EX',String(Math.max(1,Math.ceil((session.expiresAt-now)/1000)))],{env});
   settled=true;keepLock=false;
  }
  const credits=ticket?{charged:ticket.credits,remaining:ticket.remaining,resetsAt:ticket.resetsAt}:{charged:0};
  settled=true;
  return await finishChatRequest(claim,json({...data,credits},response.status),{env,run,now});
 }catch{
  if(ticket&&!settled&&!keepLock){try{await ticket.refund()}catch{keepLock=true}}
  return json({code:'tool_request_unknown',error:'לא ניתן לאמת את מצב הבקשה. אל תפעיל אותה מחדש כרגע.',...(body.requestId?{requestId:body.requestId}:{})},503);
 }finally{
  if(lockKey&&token&&!keepLock){try{await run(['EVAL',unlock,'1',lockKey,token],{env})}catch{}}
 }
}
