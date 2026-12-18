import {createHash,randomUUID} from 'node:crypto';
import {israelChatStocks} from '../chat-stock-catalogue.mjs';
import {securityPriceUnits,normalizeSecurityPrices} from '../security-price-units.mjs';
import {marketCoverage} from '../market-quality.mjs';
import {validateBar} from '../netlify/functions/market.mjs';
import {publicAuthConfigured} from './auth-core.mjs';
import {isChatOwner} from './owner-chat.mjs';
import {command,storageKey} from './storage.mjs';
import {twelveSettings} from './twelve-config.mjs';
import {MarketError,reserveMarketCredits} from './market-feed.mjs';
import {readIsraelFx} from './israel-fx.mjs';
import {prepareDailyCandles} from '../candle-quality.mjs';
const listings=new Map(israelChatStocks.map(asset=>[asset.symbol,asset]));
const supported=new Set(['Common Stock','REIT','Limited Partnership','ETF']);
export const isTaseSymbol=symbol=>/^(?:TASE|TLV):/i.test(String(symbol||'').trim());
export function taseConfigured(env=process.env){
 try{return publicAuthConfigured(env)&&env.ASAF_TASE_ENABLED==='true'&&env.ASAF_TASE_DISPLAY_LICENSE_CONFIRMED==='true'&&!!env.TWELVE_DATA_API_KEY&&twelveSettings(env).intervals.includes('1day');}catch{return false;}
}
export function taseAccessAllowed(memberId,env=process.env){return taseConfigured(env)&&(env.ASAF_TASE_PUBLIC_LICENSE_CONFIRMED==='true'||isChatOwner({id:memberId},env));}
export const approvedTaseSymbols=()=>[...listings.values()].filter(asset=>supported.has(asset.instrumentType)).map(asset=>asset.symbol);
export function taseSelection(selected,interval='1day'){
 const symbol=String(selected||'').trim().toUpperCase().replace(/^TLV:/,'TASE:'),asset=listings.get(symbol);
 if(!asset)throw new MarketError('נייר הערך לא נמצא ברשימת תל אביב המאומתת.',400);
 if(!supported.has(asset.instrumentType))throw new MarketError('מחירי אג״ח דורשים יחידות ערך נקוב נפרדות; גרף מניות אינו מתאים להם.',422);
 if(interval!=='1day')throw new MarketError('נתוני תל אביב זמינים בסוף יום בלבד. בחר 1day.',400);
 return {symbol,asset};
}
export function taseSnapshotKey(symbol,env=process.env){return storageKey('market:tase:snapshot:v1:'+symbol+':'+createHash('sha256').update(JSON.stringify({history:twelveSettings(env).historyBars,public:env.ASAF_TASE_PUBLIC_LICENSE_CONFIRMED==='true',owner:env.ASAF_CHAT_OWNER_MEMBER_ID})).digest('hex').slice(0,16),env);}
export async function readTaseSnapshot({selected,interval='1day',memberId=null,env=process.env,run=command,fetcher=fetch,now=Date.now(),cachedOnly=false,maxAgeMs=60000,unadjustedVolume=false}={}){
 if(!taseAccessAllowed(memberId,env))throw new MarketError('מחירים וגרפים לתל אביב ממתינים להפעלת הרשאות נתוני ישראל.',403);
 const {symbol,asset}=taseSelection(selected,interval),key=taseSnapshotKey(symbol,env);
 if(unadjustedVolume)throw new MarketError('אימות נפח למסחר בישראל אינו מופעל.',422);
 const raw=await run(['GET',key],{env});if(raw){let cached;try{cached=JSON.parse(raw)}catch{}const age=now-Date.parse(cached?.receivedAt);if(cached?.symbol===symbol&&cached.interval==='1day'&&cached.currency==='ILS'&&cached.priceUnit==='major'&&Array.isArray(cached.bars)&&cached.bars.length>=21&&age>=0&&age<maxAgeMs){try{const checked=prepareDailyCandles(cached.bars,{now,exchangeTimezone:'Asia/Jerusalem',minBars:21});return {...cached,bars:checked.bars,dataQuality:checked.quality.status==='filtered'?checked.quality:cached.dataQuality||checked.quality,latestBarTime:checked.bars.at(-1).date,cached:true};}catch(e){throw new MarketError(e.message,422);}}}
 if(cachedOnly)throw new MarketError('יש לטעון מחדש את הגרף היומי של תל אביב.',409);
 const lock=key+':lock',token=randomUUID();if(await run(['SET',lock,token,'NX','EX','20'],{env})!=='OK')throw new MarketError('הגרף מתעדכן כרגע. נסה שוב בעוד כמה שניות.',429);
 try{
  await reserveMarketCredits({env,run,now});
  const url=new URL('https://api.twelvedata.com/time_series');url.search=new URLSearchParams({apikey:env.TWELVE_DATA_API_KEY,symbol:symbol.slice(5),exchange:'TASE',country:'Israel',interval:'1day',outputsize:String(twelveSettings(env).historyBars+1),format:'JSON',timezone:'Asia/Jerusalem',adjust:'splits'}).toString();
  const response=await fetcher(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new MarketError('ספק נתוני תל אביב אינו זמין כרגע.',response.status===429?429:502);
  const data=await response.json();if(data.status==='error'||!Array.isArray(data.values))throw new MarketError('המסלול אינו מאפשר גישה לנתוני נייר הערך בישראל.',Number(data.code)===429?429:422);
  const meta=data.meta||{};
  if(meta.symbol!==symbol.slice(5)||meta.interval!=='1day'||meta.mic_code!=='XTAE'||meta.exchange_timezone!=='Asia/Jerusalem'||!['TASE','Tel Aviv Stock Exchange'].includes(meta.exchange))throw new MarketError('הספק החזיר זהות נייר או בורסה שאינה תואמת לתל אביב.',502);
  const units=securityPriceUnits({currency:meta.currency,instrumentType:asset.instrumentType});if(!units||units.currency!=='ILS')throw new MarketError('יחידות המחיר של נייר הערך לא אומתו. לא מוצג מחיר משוער.',422);
  const normalizedBars=[];
  for(const value of data.values){const bar=validateBar(value);if(!bar)throw new MarketError('הספק החזיר נר יומי לא תקין או חלקי.',502);const normalized=normalizeSecurityPrices(bar,{currency:meta.currency,instrumentType:asset.instrumentType});const clean={...bar,...Object.fromEntries(['open','high','low','close'].map(field=>[field,normalized[field]]))};normalizedBars.push({...clean,...Object.fromEntries(['complete','is_final','is_partial'].filter(key=>value[key]!==undefined).map(key=>[key,value[key]]))});}
  let prepared;try{prepared=prepareDailyCandles(normalizedBars,{now,exchangeTimezone:'Asia/Jerusalem',minBars:21});}catch(e){throw new MarketError(e.message,422);}
  const bars=prepared.bars.slice(-twelveSettings(env).historyBars);
  if(bars.length<21)throw new MarketError('נדרשים לפחות 21 נרות יומיים שהושלמו לתל אביב.',422);
  const result={dataQuality:prepared.quality,source:'Twelve Data',symbol,market:'IL',instrumentType:asset.instrumentType,interval:'1day',bars,...units,exchange:'TASE',exchangeTimezone:'Asia/Jerusalem',barPolicy:'previous-daily-sessions',latestBarMayBePartial:false,receivedAt:new Date(now).toISOString(),latestBarTime:bars.at(-1).date,excludedCurrentBars:prepared.quality.excludedOpenCount,coverage:marketCoverage('1day')+' תל אביב · סוף יום בלבד · מחירים בשקלים (ILS).',volumeCoverage:'unconfirmed',volumeBasis:null,volumeConflictDates:[],priceAdjustment:'splits',delayMinutes:null,extendedHours:false,fx:await readIsraelFx({env,run,fetcher,now})};
  await run(['SET',key,JSON.stringify(result),'EX','172800'],{env});return {...result,cached:false};
 }finally{try{await run(['EVAL',"if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",'1',lock,token],{env})}catch{}}
}
