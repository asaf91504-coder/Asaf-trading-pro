import {creditsEnabled} from '../../server/plans.mjs';
import {isChatOwner} from '../../server/owner-chat.mjs';
import {readChatRequest,validChatRequestId,chatRequestFingerprint} from '../../server/chat-requests.mjs';
import {runCreditTool} from '../../server/tool-credits.mjs';
import {ventureChart} from '../../server/venture-presentation.mjs';
import {scannerChartContext} from '../../server/scanner-chart.mjs';
import {validateChartActions} from '../../chat-chart-actions.mjs';
import {currentUser} from '../../server/auth-core.mjs';
import {aiProviderConfig,openaiDataAllowed} from '../../server/ai-provider.mjs';
import {subscriptionGuard} from '../../server/billing.mjs';
import {command,storageKey} from '../../server/storage.mjs';
import {taseConfigured,taseAccessAllowed,approvedTaseSymbols} from '../../server/tase-market.mjs';
import {publicMarketConfigured,approvedChartSymbols,marketAccessAllowed,privateMarketTrial,configuredMarketIntervals,readMarketSnapshot,marketConfigurationIssues,MarketError} from '../../server/market-feed.mjs';
export {publicMarketConfigured};
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const QUOTA="for i=1,#KEYS do local n=tonumber(redis.call('GET',KEYS[i]) or '0');if n>=tonumber(ARGV[i]) then return 0 end end;for i=1,#KEYS do redis.call('INCR',KEYS[i]);redis.call('EXPIRE',KEYS[i],tonumber(ARGV[#KEYS+i])) end;return 1";
export function createPublicMarketHandler({env=process.env,run=command,fetcher=fetch,now=()=>Date.now()}={}){return async request=>{
 let viewer;try{viewer=privateMarketTrial(env)||taseConfigured(env)?await currentUser(request,{env,run}):null;}catch{return reply({error:'Authentication unavailable'},503)}
 const usEnabled=marketAccessAllowed(viewer?.id,env,now()),taseEnabled=taseAccessAllowed(viewer?.id,env),enabled=usEnabled||taseEnabled;
 if(request.method==='GET')return reply({enabled,presentation:'server-raster',refreshSeconds:60,tase:{enabled:taseEnabled,intervals:['1day'],currency:'ILS',priceUnit:'major',coverage:'end-of-day',aiAnalysisEnabled:false,...(taseEnabled?{symbols:approvedTaseSymbols()}:{} )},...(!enabled&&privateMarketTrial(env)&&viewer?.id&&viewer.id===env.ASAF_TWELVE_TRIAL_MEMBER_ID?{configurationIssues:marketConfigurationIssues(env)}:{}),...(enabled?{symbols:[...(usEnabled?approvedChartSymbols(env):[]),...(taseEnabled?approvedTaseSymbols():[])],privateTrial:privateMarketTrial(env),trialEndsAt:privateMarketTrial(env)?env.ASAF_TWELVE_TRIAL_ENDS_AT:null,delayMinutes:Number(env.ASAF_MARKET_DELAY_MINUTES),provider:'Twelve Data',aiAnalysisEnabled:usEnabled&&env.ASAF_MARKET_AI_LICENSE_CONFIRMED==='true'&&(aiProviderConfig(env).provider!=='openai'||openaiDataAllowed('Twelve Data',env)),intervals:usEnabled?configuredMarketIntervals(env):['1day']}:{})});
 if(request.method!=='POST')return reply({error:'POST only'},405);if(!enabled)return reply({error:'נתוני השוק ממתינים למנוי, רישוי והפעלה.'},503);
 if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Origin mismatch'},403);if(!(request.headers.get('content-type')||'').toLowerCase().includes('application/json'))return reply({error:'JSON only'},415);
 try{const user=await currentUser(request,{env,run});if(!user)return reply({error:'יש להיכנס לחשבון לפני טעינת נתוני שוק.'},401);const raw=await request.text();if(raw.length>8192)return reply({error:'Request too large'},413);let body;try{body=JSON.parse(raw)}catch{return reply({error:'Invalid JSON'},400)}
  let actions;try{actions=validateChartActions(body.actions||[])}catch{return reply({error:'Invalid chart actions'},400)}
  const billingBlock=await subscriptionGuard(user,{env,run,now:now()});if(billingBlock)return billingBlock;
  const minute=Math.floor(now()/60000);if(await run(['EVAL',QUOTA,'2',storageKey('market:requests:'+minute,env),storageKey('market:member:'+user.id+':'+minute,env),'120','12','120','120'],{env})!==1)return reply({error:'יותר מדי בקשות לנתוני שוק.'},429);
  if(body.scannerContext!==undefined){
   if((body.interval||'1day')!=='1day')throw new MarketError('גרף הסריקה משתמש בנרות יומיים.',400);
   const chart=await scannerChartContext({selected:body.symbol,context:body.scannerContext,memberId:user.id,env,run,fetcher,now:now()});
   const selectedActions=body.scannerContext.autoAnnotate===false?actions:chart.actions;
   if(body.scannerContext.autoAnnotate===false&&creditsEnabled(env)&&!isChatOwner(user,env)){
    const saved=validChatRequestId(body.analysisRequestId)?await readChatRequest(user.id,body.analysisRequestId,{env,run,now:now()}):null;
    const previous=saved?.ok?await saved.json():null;
    if(previous?.presentation!=='server-raster'||previous.request?.state!=='completed'||previous.symbol!==chart.snapshot.symbol||previous.receivedAt!==chart.snapshot.receivedAt||chatRequestFingerprint(previous.scannerContext)!==chatRequestFingerprint(chart.context))return reply({code:'chart_credit_receipt_required',error:'יש לפתוח מחדש את הגרף המסומן לפני עדכון התצוגה.'},400);
   }
   const render=async()=>reply({analysisRequestId:body.scannerContext.autoAnnotate===false?body.analysisRequestId:body.requestId,...await ventureChart(chart.snapshot,selectedActions,{language:body.language,scanner:true,tradeScenario:chart.tradeScenario,visibleCandles:200}),scannerContext:chart.context,scenarioStage:chart.scenarioStage,researchActions:selectedActions});
   return body.scannerContext.autoAnnotate===false?render():runCreditTool({kind:'chart',member:user,body,env,run,now:now()},render);
  }
  const snapshot=await readMarketSnapshot({selected:body?.symbol,interval:body?.interval||'1day',memberId:user.id,env,run,fetcher,now:now(),cachedOnly:body.cachedOnly===true,maxAgeMs:body.cachedOnly===true?15*60000:60000});
  return reply(await ventureChart(snapshot,actions,{language:body.language}));
 }catch(e){return reply({error:e instanceof MarketError?e.message:'חיבור הנתונים אינו זמין. הגרף הקיים לא שונה.'},e instanceof MarketError?e.status:503)}
}}
export default request=>createPublicMarketHandler()(request);
