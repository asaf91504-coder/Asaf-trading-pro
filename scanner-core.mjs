import {comparableDailyVolume,partialVolumeReason,volumeUnavailableReason} from './comparable-volume.mjs';
import {screeningCurrencyEvidence} from './security-price-units.mjs';
import {patternResearch,patternLabels} from './pattern-research.mjs';
import {parseCSV,analyze} from './analyzer.mjs';
import {indicatorSnapshot} from './chart-indicators.mjs';
import {prepareDailyCandles} from './candle-quality.mjs';
export function scanFile(name,text){
 const all=parseCSV(text,{deduplicate:false,includeInvalid:true}),bars=all;
 const tickers=[...new Set(all.map(b=>b.ticker).filter(Boolean))];
 if(tickers.length>1)throw Error('הקובץ מכיל כמה מניות; יש להפריד לקבצים');
 if(bars.some(b=>b.date?.length>10))throw Error('הסורק משתמש בנרות יומיים בלבד כדי להשוות MA ו-ATR; לגרף ניתן להעלות גם נתונים תוך־יומיים');
 const inferred=String(name).replace(/\.csv$/i,'').toUpperCase();
 const symbol=tickers[0]||(/^[A-Z0-9:._-]{1,30}$/.test(inferred)?inferred:null);
 if(!symbol)throw Error('אין סימול בקובץ. הוסף עמודת Symbol או שם קובץ כמו AAPL.csv');
 return {...scanBars(symbol,bars,undefined,{maxBars:200}),symbolFrom:tickers.length?'column':'filename'};
}
export function scanBars(symbol,bars,providerMeta,{maxBars=2000}={}){
 const prepared=prepareDailyCandles(bars,{...providerMeta,exchangeTimezone:providerMeta?.exchangeTimezone||'UTC'});bars=prepared.bars.slice(-maxBars);
 const incomplete=prepared.quality.rejectedCount||prepared.quality.excludedIncompleteCount;
 const volumeComparison=providerMeta===undefined&&!incomplete?null:comparableDailyVolume(bars,incomplete?{...providerMeta,volumeBasis:null}:providerMeta);
 const volumesSafe=volumeComparison===null||comparableDailyVolume(bars,providerMeta,{verifyWholeSeries:true}).status==='verified';
 const indicators=indicatorSnapshot(volumesSafe?bars:bars.map(b=>({...b,volume:null})));
 return {symbol,bars,dataQuality:prepared.quality,...(providerMeta?.currency?{currency:providerMeta.currency,priceUnit:providerMeta.priceUnit,instrumentType:providerMeta.instrumentType,fx:providerMeta.fx}:{}),volumeComparison,research:patternResearch(bars),summary:{...analyze(bars,providerMeta),dataQuality:prepared.quality,...(volumeComparison?{volumeRatio:volumeComparison.ratio}:{}),rsi14:indicators.rsi14,macd:indicators.macd12269.line,macdSignal:indicators.macd12269.signal,macdHistogram:indicators.macd12269.histogram,stochasticK:indicators.stochastic1433.k,stochasticD:indicators.stochastic1433.d,obv:indicators.obv,obvPrevious:indicators.obvPrevious,adx14:indicators.dmi14.adx,plusDI14:indicators.dmi14.plusDI,minusDI14:indicators.dmi14.minusDI,supertrend:indicators.supertrend103.value,supertrendDirection:indicators.supertrend103.direction},symbolFrom:'provider'};
}
export function screenResult(record,{minPrice=5,minMarketCap=0,minVolume=1,above20=true,minATR=0,breakout20=false,risingVolume=false,rsiEnabled=false,minRSI=0,maxRSI=100,macdAboveSignal=false,macdPositive=false,stochasticAboveSignal=false,obvRising=false,adxEnabled=false,minADX=25,diDirection='any',supertrendDirection='any',pattern='any',scenarioSide='any',crossedOnly=false,minMeasuredMove=0,minScenarioRR=0}={}){
 const a=record.summary,reasons=[],currencyEvidence=screeningCurrencyEvidence(record);
 if(!currencyEvidence.isEquity)reasons.push('נייר הערך אינו מניה עם סוג ויחידות מחיר מאומתים');
 if(!Number.isFinite(minMarketCap)||minMarketCap<0)reasons.push('סף שווי השוק אינו תקין');
 else if(minMarketCap>0){if(currencyEvidence.marketCapUsd===null)reasons.push('שווי שוק לא מאומת או פג תוקף');else if(currencyEvidence.marketCapUsd<minMarketCap)reasons.push('שווי שוק מתחת ל־$'+minMarketCap.toLocaleString('en-US'))}
 if(currencyEvidence.priceUsd===null)reasons.push('מטבע, יחידת מחיר או שער דולר מאומת אינם זמינים');
 else if(currencyEvidence.priceUsd<=minPrice)reasons.push('מחיר אינו מעל '+minPrice);
 if(above20&&!a.aboveMA20)reasons.push(a.sma20==null?a.indicatorAvailability?.MA20.reason||'אין מספיק נרות לחישוב MA20':'מתחת ל-MA20 או שווה לו');
 const volumeUnverifiable=record.volumeComparison?.status==='unverifiable';
 const volumePartial=record.volumeComparison?.coverage==='partial';
 const volumeRequired=minVolume>0||risingVolume||obvRising;
 const marketVolumeUnconfirmed=volumeUnverifiable||volumePartial;
 // A scoped ratio can be displayed for a consistent partial feed, but
 // selecting any volume rule still requires confirmed market-wide evidence.
 if(marketVolumeUnconfirmed){if(volumeRequired)reasons.push(volumePartial?partialVolumeReason:volumeUnavailableReason);}
 else if(a.volumeRatio===null)reasons.push('מחזור חסר');
 else if(a.volumeRatio<minVolume)reasons.push('מחזור יחסי נמוך');
 if(minATR>0&&(a.atrPercent==null||a.atrPercent<minATR))reasons.push('ATR% מתחת לסף או חסר');
 if(breakout20&&!a.breakout20)reasons.push('אין סגירה מעל שיא 20 הימים הקודמים');
 if(rsiEnabled){if(![minRSI,maxRSI].every(v=>Number.isFinite(v)&&v>=0&&v<=100)||minRSI>maxRSI)reasons.push('טווח RSI אינו תקין');else if(!Number.isFinite(a.rsi14))reasons.push('אין מספיק נרות ל-RSI14');else if(a.rsi14<minRSI||a.rsi14>maxRSI)reasons.push('RSI14 מחוץ לטווח שנבחר')}
 if(macdAboveSignal){if(!Number.isFinite(a.macd)||!Number.isFinite(a.macdSignal))reasons.push('אין מספיק נרות לקו איתות MACD');else if(a.macd<=a.macdSignal)reasons.push('MACD אינו מעל קו האיתות')}
 if(macdPositive){if(!Number.isFinite(a.macd))reasons.push('אין מספיק נרות ל-MACD');else if(a.macd<=0)reasons.push('MACD אינו חיובי')}
 if(stochasticAboveSignal){if(!Number.isFinite(a.stochasticK)||!Number.isFinite(a.stochasticD))reasons.push('אין Stochastic מוגדר: היסטוריה או טווח מחיר חסרים');else if(a.stochasticK<=a.stochasticD)reasons.push('Stochastic %K אינו מעל %D')}
 if(obvRising&&!marketVolumeUnconfirmed){if(!Number.isFinite(a.obv)||!Number.isFinite(a.obvPrevious))reasons.push('אין רצף מחזורים מלא לחישוב OBV');else if(a.obv<=a.obvPrevious)reasons.push('OBV אינו עולה בנר האחרון')}
 if(adxEnabled){if(!Number.isFinite(minADX)||minADX<0||minADX>100)reasons.push('סף ADX אינו תקין');else if(!Number.isFinite(a.adx14))reasons.push('אין מספיק נרות תקינים ל-ADX14 (נדרשים 28)');else if(a.adx14<minADX)reasons.push('ADX14 מתחת לסף שנבחר')}
 if(!['any','up','down'].includes(diDirection))reasons.push('כיוון DMI אינו תקין');
 else if(diDirection!=='any'){if(!Number.isFinite(a.plusDI14)||!Number.isFinite(a.minusDI14))reasons.push('אין מספיק נרות ל-DMI14');else if(diDirection==='up'?a.plusDI14<=a.minusDI14:a.minusDI14<=a.plusDI14)reasons.push('כיוון DMI אינו מתאים או שהקווים שווים')}
 if(!['any','up','down'].includes(supertrendDirection))reasons.push('כיוון Supertrend אינו תקין');
 else if(supertrendDirection!=='any'&&(!Number.isFinite(a.supertrend)||a.supertrendDirection!==supertrendDirection))reasons.push('Supertrend אינו בכיוון שנבחר או חסר');
 if(risingVolume){
  const last=record.bars.at(-1),prior=record.bars.at(-2);
  if(!prior||last.close<=prior.close)reasons.push('הסגירה אינה מעל הסגירה הקודמת');
  if(!marketVolumeUnconfirmed&&(record.volumeComparison?record.volumeComparison.aboveAverage!==true:a.volumeRatio===null||a.volumeRatio<=1))reasons.push('אין מחזור מעל ממוצע 20 הימים הקודמים');
 }
 if(!['any','long','short'].includes(scenarioSide))reasons.push('כיוון תרחיש אינו תקין');
 if(pattern!=='any'&&!Object.hasOwn(patternLabels,pattern))reasons.push('סוג תבנית אינו תקין');
 if(!Number.isFinite(minMeasuredMove)||minMeasuredMove<0||minMeasuredMove>1000||!Number.isFinite(minScenarioRR)||minScenarioRR<0||minScenarioRR>100)reasons.push('ספי תרחיש אינם תקינים');
 if(pattern!=='any'||scenarioSide!=='any'||crossedOnly||minMeasuredMove>0||minScenarioRR>0){
  const candidates=(record.research?.candidates||[]).filter(c=>pattern==='any'||c.kind===pattern);
  if(!record.research?.available)reasons.push('אין נתוני מחקר יומיים לתבניות');
  else if(!candidates.length)reasons.push('לא נמצא מועמד לתבנית שנבחרה');
  else if(!candidates.some(c=>(!crossedOnly||c.stage==='crossed')&&(scenarioSide==='any'||c.scenario?.side===scenarioSide)&&(!(minMeasuredMove>0||minScenarioRR>0)||(c.scenario&&c.scenario.movePercent>=minMeasuredMove&&c.scenario.riskReward>=minScenarioRR))))reasons.push('המועמדים אינם עומדים בכיוון, בחצייה או בספי התרחיש שנבחרו');
 }
 return {matches:!reasons.length,reasons};
}
export function safeSourceUrl(value){const u=new URL(value);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error('יש להזין קישור HTTP/HTTPS ללא פרטי גישה');return u.href}
export const csvCell=value=>'"'+String(value??'').replaceAll('"','""')+'"';
