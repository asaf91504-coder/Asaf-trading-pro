import {ventureChart} from '../../server/venture-presentation.mjs';
import {scannerChartContext} from '../../server/scanner-chart.mjs';
import {validateChartActions} from '../../chat-chart-actions.mjs';
import {currentUser} from '../../server/auth-core.mjs';
import {aiProviderConfig,openaiDataAllowed} from '../../server/ai-provider.mjs';
import {subscriptionGuard} from '../../server/billing.mjs';
import {command,storageKey} from '../../server/storage.mjs';
import {publicMarketConfigured,approvedChartSymbols,marketAccessAllowed,privateMarketTrial,configuredMarketIntervals,readMarketSnapshot,marketConfigurationIssues,MarketError} from '../../server/market-feed.mjs';
export {publicMarketConfigured};
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const QUOTA="for i=1,#KEYS do local n=tonumber(redis.call('GET',KEYS[i]) or '0');if n>=tonumber(ARGV[i]) then return 0 end end;for i=1,#KEYS do redis.call('INCR',KEYS[i]);redis.call('EXPIRE',KEYS[i],tonumber(ARGV[#KEYS+i])) end;return 1";
export function createPublicMarketHandler({env=process.env,run=command,fetcher=fetch,now=()=>Date.now()}={}){return async request=>{
 let viewer;try{viewer=privateMarketTrial(env)?await currentUser(request,{env,run}):null;}catch{return reply({error:'Authentication unavailable'},503)}
 const enabled=marketAccessAllowed(viewer?.id,env,now());if(request.method==='GET')return reply({enabled,presentation:'server-raster',refreshSeconds:60,...(!enabled&&privateMarketTrial(env)&&viewer?.id&&viewer.id===env.ASAF_TWELVE_TRIAL_MEMBER_ID?{configurationIssues:marketConfigurationIssues(env)}:{}),...(enabled?{symbols:approvedChartSymbols(env),privateTrial:privateMarketTrial(env),trialEndsAt:privateMarketTrial(env)?env.ASAF_TWELVE_TRIAL_ENDS_AT:null,delayMinutes:Number(env.ASAF_MARKET_DELAY_MINUTES),provider:'Twelve Data',aiAnalysisEnabled:env.ASAF_MARKET_AI_LICENSE_CONFIRMED==='true'&&(aiProviderConfig(env).provider!=='openai'||openaiDataAllowed('Twelve Data',env)),intervals:configuredMarketIntervals(env)}:{})});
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
   return reply({...await ventureChart(chart.snapshot,selectedActions,{language:body.language,scanner:true,tradeScenario:chart.tradeScenario,visibleCandles:200}),scannerContext:chart.context,scenarioStage:chart.scenarioStage,researchActions:selectedActions});
  }
  const snapshot=await readMarketSnapshot({selected:body?.symbol,interval:body?.interval||'1day',memberId:user.id,env,run,fetcher,now:now(),cachedOnly:body.cachedOnly===true,maxAgeMs:body.cachedOnly===true?15*60000:60000});
  return reply(await ventureChart(snapshot,actions,{language:body.language}));
 }catch(e){return reply({error:e instanceof MarketError?e.message:'חיבור הנתונים אינו זמין. הגרף הקיים לא שונה.'},e instanceof MarketError?e.status:503)}
}}
export default request=>createPublicMarketHandler()(request);
