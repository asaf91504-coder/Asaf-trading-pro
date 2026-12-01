export function createChatRequestTracker({storage=globalThis.sessionStorage,randomId=()=>globalThis.crypto.randomUUID()}={}){
 const key='asaf_pending_chat_requests_v1';let records=[];
 try{const saved=JSON.parse(storage?.getItem(key)||'[]');if(Array.isArray(saved))records=saved.filter(r=>typeof r?.id==='string'&&typeof r.memberId==='string'&&typeof r.message==='string')}catch{}
 const save=()=>{try{storage?.setItem(key,JSON.stringify(records))}catch{}};
 return {
  find:(memberId,message)=>records.find(r=>r.memberId===memberId&&r.message===message),
  list:memberId=>records.filter(r=>r.memberId===memberId),
  remember(payload,memberId){
   if(!payload.requestId)payload.requestId=randomId();
   if(memberId&&!records.some(r=>r.memberId===memberId&&r.id===payload.requestId)){
    // Save recovery metadata only; never persist chart data, images or history.
    if(records.filter(r=>r.memberId===memberId).length>=50)throw Error('Check pending chat requests before sending more.');
    records.push({id:payload.requestId,memberId,message:payload.message,language:payload.language});save();
   }
   return payload;
  },
  resolve(id,memberId){records=records.filter(r=>r.id!==id||r.memberId!==memberId);save()}
 };
}
