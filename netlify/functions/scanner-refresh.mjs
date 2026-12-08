import {refreshSharedScan,sharedScannerKey} from '../../server/shared-scanner.mjs';
import runtimeContext from '../../server/runtime-context.mjs';
import {command} from '../../server/storage.mjs';
import {syncProviderQuota} from '../../server/provider-quota.mjs';
import {marketAccessAllowed,privateMarketTrial} from '../../server/market-feed.mjs';
// Minute ticks spread one three-hour cycle across bounded batches; idle ticks do not
// contact Twelve Data. Netlify does not expose scheduled functions as public URLs.
export default async function handler(){
 const signal=AbortSignal.timeout(24000);
 const fetcher=(url,options={})=>fetch(url,{...options,signal:options.signal?AbortSignal.any([signal,options.signal]):signal});
 const run=(args,options)=>command(args,{...options,fetcher});
 try{
  const env=process.env,memberId=privateMarketTrial(env)?env.ASAF_TWELVE_TRIAL_MEMBER_ID:null;
  if(env.ASAF_HOURLY_SCANNER_ENABLED==='true'&&marketAccessAllowed(memberId)){
   // Migrate the current legacy review book even if the owner does not open the page.
   if((env.CONTEXT||runtimeContext)==='production'&&new Date().getUTCMinutes()===0){
    try{await run(['PERSIST',sharedScannerKey(env)+':reviews'],{env})}catch{}
   }
   await syncProviderQuota({run,fetcher});
  }
  return Response.json(await refreshSharedScan({run,fetcher}));
 }
 catch{return Response.json({status:'unavailable'},{status:503})}
}
