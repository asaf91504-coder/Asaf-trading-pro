import {command,storageKey} from './storage.mjs';
import {verifiedUsdIls} from '../security-price-units.mjs';
export const BOI_RATES_URL='https://www.boi.org.il/PublicApi/GetExchangeRates?asXml=false';
export function bankOfIsraelUsdIls(data,now=Date.now()){
 const rates=data?.exchangeRates?.filter(rate=>rate.key==='USD');if(rates?.length!==1)return null;
 const rate=rates[0];if(rate.unit!==1)return null;
 const result={source:'Bank of Israel',base:'USD',quote:'ILS',rate:rate.currentExchangeRate,asOf:rate.lastUpdate,receivedAt:new Date(now).toISOString()};
 return verifiedUsdIls(result,now)?result:null;
}
export async function readIsraelFx({env=process.env,run=command,fetcher=fetch,now=Date.now()}={}){
 const key=storageKey('market:fx:boi:usd-ils:v1',env);
 try{
  const raw=await run(['GET',key],{env});if(raw){const cached=JSON.parse(raw);if(verifiedUsdIls(cached,now))return cached;if(cached.unavailableUntil>now)return null;}
  const lock=key+':refresh';if(await run(['SET',lock,'1','NX','EX','60'],{env})!=='OK')return null;
  const response=await fetcher(BOI_RATES_URL,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(5000)});
  const result=response.ok?bankOfIsraelUsdIls(await response.json(),now):null;
  await run(['SET',key,JSON.stringify(result||{unavailableUntil:now+300000}),'EX',result?'3600':'300'],{env});return result;
 }catch{return null;}
}
