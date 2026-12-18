import {validCandleTime} from './candle-time.mjs';

const price=value=>typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=1e12;
const fields=['open','high','low','close','volume'];
export function candlePriceIssue(bar,{requireOpen=true}={}){
 if(!bar||typeof bar!=='object')return 'missing-candle';
 if(![bar.high,bar.low,bar.close].every(price)||requireOpen&&!price(bar.open)||bar.open!=null&&!price(bar.open))return 'invalid-price';
 if(bar.high<bar.low||bar.close<bar.low||bar.close>bar.high||bar.open!=null&&(bar.open<bar.low||bar.open>bar.high))return 'invalid-ohlc-range';
 if(bar.volume!=null&&(typeof bar.volume!=='number'||!Number.isFinite(bar.volume)||bar.volume<0||bar.volume>1e18))return 'invalid-volume';
 return null;
}
export class CandleQualityError extends Error{
 constructor(message,quality){super(message);this.name='CandleQualityError';this.code='daily_candle_quality';this.quality=quality;}
}
export function indicatorAvailability(count){
 return Object.fromEntries([['MA20',20],['MA150',150],['ATR14',15]].map(([name,required])=>[name,{available:count>=required,required,actual:count,reason:count>=required?null:`${name} לא זמין: נדרשים ${required} נרות תקינים וסגורים; התקבלו ${count}.`}])) ;
}
// One exchange-local daily date, with no inferred weekends or trading holidays.
// Today's candle is excluded even if an upstream system prematurely calls it final.
export function prepareDailyCandles(input,{now=Date.now(),exchangeTimezone='UTC',requireOpen=true,minBars=1,excludeCurrent=true}={}){
 if(!Array.isArray(input)||input.length>10000)throw new CandleQualityError('סדרת הנרות היומיים אינה תקינה או גדולה מדי.',null);
 let today;try{today=new Intl.DateTimeFormat('en-CA',{timeZone:exchangeTimezone||'UTC',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));}catch{throw new CandleQualityError('אזור הזמן או מועד בדיקת הנרות אינם תקינים.',null);}
 const rejected=[],open=[],conflicts=new Set(),unique=new Map();let duplicates=0,incomplete=0;
 for(const [index,bar] of input.entries()){
  const date=bar?.date;
  let reason=typeof date!=='string'||date.length!==10||!validCandleTime(date)?'invalid-date':date>today?'future-date':null;
  if(reason){rejected.push({index,date:typeof date==='string'?date.slice(0,30):null,reason});continue;}
  if(excludeCurrent&&date===today||bar.complete===false||bar.is_final===false||bar.is_partial===true||bar.intraperiod===true){open.push(date);if(date<today)incomplete++;continue;}
  reason=candlePriceIssue(bar,{requireOpen});if(reason){rejected.push({index,date,reason});continue;}
  const previous=unique.get(date);
  if(previous){if(fields.some(field=>(previous[field]??null)!==(bar[field]??null)))conflicts.add(date);else duplicates++;}
  else unique.set(date,bar);
 }
 // Conflicting versions have no arbitrary winner: no calculation can consume them.
 const bars=conflicts.size?[]:[...unique.values()].sort((a,b)=>a.date.localeCompare(b.date));
 const notes=[...(rejected.length?[`${rejected.length} נרות פגומים הוצאו מהחישוב.`]:[]),...(open.length?[`${open.length} נרות יומיים פתוחים הוחרגו מהחישוב.`]:[]),...(duplicates?[`${duplicates} כפילויות זהות נספרו פעם אחת.`]:[])];
 const quality={version:1,status:conflicts.size?'conflict':rejected.length||open.length||duplicates?'filtered':'valid',inputCount:input.length,validCount:bars.length,rejectedCount:rejected.length,excludedOpenCount:open.length,excludedIncompleteCount:incomplete,duplicateCount:duplicates,conflictDates:[...conflicts].sort().slice(0,10),rejected:rejected.slice(0,10),notes,indicators:indicatorAvailability(bars.length)};
 if(conflicts.size)throw new CandleQualityError('נמצאו נרות סותרים לאותו תאריך: '+quality.conflictDates.join(', ')+'. החישוב נעצר.',quality);
 if(bars.length<minBars)throw new CandleQualityError(`נדרשים לפחות ${minBars} נרות יומיים תקינים וסגורים; נותרו ${bars.length}.`+(notes.length?' '+notes.join(' '):''),quality);
 return {bars,quality};
}
export function prepareAnalysisCandles(input,meta={}){
 const daily=meta.interval==='1day'||meta.interval===undefined&&Array.isArray(input)&&input.some(bar=>typeof bar?.date==='string'&&bar.date.length===10);
 return daily?prepareDailyCandles(input,meta):{bars:input,quality:null};
}
