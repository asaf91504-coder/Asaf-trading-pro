import {createHash,randomUUID} from 'node:crypto';
import {command,storageKey} from './storage.mjs';
import {chatRequestCopy} from '../chat-request-copy.mjs';

export const validChatRequestId=id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
const hash=value=>createHash('sha256').update(value).digest('hex');
const keysFor=(memberId,id,env)=>{if(!validChatRequestId(id))throw Error('Invalid chat request ID');const key=storageKey('chat-request:'+hash(memberId)+':'+id.toLowerCase(),env);return [key,key+':result']};
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
 return value;
}
export function chatRequestFingerprint(body){const {requestId,creditConsent,...input}=body;return hash(JSON.stringify(canonical(input)))}
const CLAIM=`-- chat-request-claim
local old=redis.call('GET',KEYS[1])
if old then return {0,old,redis.call('GET',KEYS[2]) or ''} end
redis.call('SET',KEYS[1],ARGV[1]);return {1,ARGV[1],''}`;
const READ=`-- chat-request-read
return {redis.call('GET',KEYS[1]) or '',redis.call('GET',KEYS[2]) or ''}`;
const FINISH=`-- chat-request-finish
if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end
redis.call('SET',KEYS[2],ARGV[3],'EX',604800)
redis.call('SET',KEYS[1],ARGV[2]);return 1`;
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function unknownChatRequest(id,language){return json({code:'chat_request_unknown',error:chatRequestCopy('unknown',language),request:{id,state:'unknown'}},409)}
function existingResponse(record,cached,{language,now}){
 if(record.state==='processing')return now-record.startedAt>120000?unknownChatRequest(record.id,language):json({code:'chat_request_processing',error:chatRequestCopy('processing',language),request:{id:record.id,state:'processing'}},409);
 if(!cached)return json({code:'chat_request_result_expired',error:chatRequestCopy('expired',language),request:{id:record.id,state:record.state,charged:record.charged,replayed:true}},410);
 const saved=JSON.parse(cached),data={...saved.data,request:{id:record.id,state:record.state,charged:record.charged,replayed:true}};
 // A replay is not another debit, and the saved balance may be outdated.
 if(data.credits)data.credits={charged:0,originalCharged:record.charged,replayed:true};
 return json(data,saved.status);
}
export async function readChatRequest(memberId,id,{env=process.env,run=command,now=Date.now(),language='he'}={}){
 const [raw,cached]=await run(['EVAL',READ,'2',...keysFor(memberId,id,env)],{env});
 return raw?existingResponse(JSON.parse(raw),cached,{language,now}):null;
}
export async function claimChatRequest(memberId,body,{env=process.env,run=command,now=Date.now()}={}){
 const keys=keysFor(memberId,body.requestId,env),fingerprint=chatRequestFingerprint(body);
 const raw=JSON.stringify({id:body.requestId,fingerprint,state:'processing',startedAt:now,owner:randomUUID()});
 const [owned,stored,cached]=await run(['EVAL',CLAIM,'2',...keys,raw],{env}),record=JSON.parse(stored);
 if(record.fingerprint!==fingerprint)return {response:json({code:'chat_request_conflict',error:chatRequestCopy('conflict',body.language),request:{id:body.requestId,state:record.state}},409)};
 if(!owned)return {response:existingResponse(record,cached,{language:body.language,now})};
 return {keys,raw,record};
}
export async function finishChatRequest(claim,response,{env=process.env,run=command,now=Date.now()}={}){
 const data=await response.json(),charged=data.credits?.charged||0,state=response.ok?'completed':'failed';
 const record={id:claim.record.id,fingerprint:claim.record.fingerprint,startedAt:claim.record.startedAt,finishedAt:now,state,charged};
 const result={status:response.status,data:{...data,request:{id:record.id,state,charged}}};
 // Keep a permanent, small marker after the seven-day answer cache expires.
 // A lost worker or storage acknowledgement never permits lock takeover.
 const args=['EVAL',FINISH,'2',...claim.keys,claim.raw,JSON.stringify(record),JSON.stringify(result)];
 try{if(await run(args,{env})===1)return json(result.data,result.status)}catch{}
 // A write acknowledgement can be lost after Redis has committed. Read-only
 // recovery is safe; never refund a completed answer or repeat inference here.
 const recovered=await readChatRequestForClaim(claim,{env,run,now});
 return recovered||unknownChatRequest(record.id,data.responseLanguage);
}
async function readChatRequestForClaim(claim,{env,run,now}){
 try{const [raw,cached]=await run(['EVAL',READ,'2',...claim.keys],{env});const record=JSON.parse(raw);return record.state!=='processing'?existingResponse(record,cached,{now}):null}catch{return null}
}
