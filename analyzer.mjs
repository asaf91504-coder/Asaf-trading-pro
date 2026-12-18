import {validCandleTime} from './candle-time.mjs';
import {prepareAnalysisCandles,CandleQualityError,indicatorAvailability} from './candle-quality.mjs';
// Local calculations only; no market data requests or paid services.
const number = value => {
  const text = String(value ?? '').replace(/,/g, '').trim();
  if (!text || /^(null|nan|n\/a|-)$/i.test(text)) return NaN;
  return Number(text);
};
function csvRow(line) {
  const cells = []; let current = '', quoted = false;
  for (let i=0; i<line.length; i++) {
    const c=line[i];
    if (c==='"' && quoted && line[i+1]==='"') {current+='"';i++;}
    else if (c==='"') quoted=!quoted;
    else if (c===',' && !quoted) {cells.push(current.trim());current='';}
    else current+=c;
  }
  cells.push(current.trim());
  return cells;
}
const parseDate = raw => {
  const value=String(raw??"").trim();
  // Preserve individual intraday candles; collapsing to YYYY-MM-DD drops all but one bar per day.
  if(/^\d{4}-\d{2}-\d{2}$/.test(value))return validCandleTime(value)?value:null;
  if(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?$/.test(value))return validCandleTime(value)?value.replace("T"," "):null;
  if(/^\d{4}\/\d{2}\/\d{2}$/.test(value)){const normalized=value.replaceAll("/","-");return validCandleTime(normalized)?normalized:null;}
  if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    if(!validCandleTime(value.slice(0,19)))return null;
    const parsed=new Date(value);
    if(!Number.isFinite(parsed.getTime()))return null;
    return parsed.toISOString().slice(0,19).replace("T"," ");
  }
  if(/^\d{10}$/.test(value)||/^\d{13}$/.test(value)){
    const parsed=new Date(Number(value)*(value.length===10?1000:1));
    if(!Number.isFinite(parsed.getTime()))return null;
    const utc=parsed.toISOString().slice(0,19).replace("T"," ");
    return utc.endsWith(" 00:00:00")?utc.slice(0,10):utc;
  }
  return null;
};
export function parseCSV(csv, {deduplicate = true,includeInvalid=false} = {}) {
  if (typeof csv !== 'string' || csv.length > 2_000_000) throw Error('קובץ גדול מדי או לא תקין');
  const lines=csv.replace(/^\uFEFF/, '').split(/\r?\n/).filter(x=>x.trim());
  if (lines.length<3) throw Error('נדרשות לפחות שתי שורות נתונים');
  const cols=csvRow(lines[0]).map(x=>x.toLowerCase().replace(/\s+/g,'').replace(/[^a-z]/g,''));
  const pick=(...names)=>cols.findIndex(x=>names.includes(x));
  const ix={date:pick('date','datetime','time'),open:pick('open'),high:pick('high'),low:pick('low'),close:pick('close'),volume:pick('volume','vol'),ticker:pick('symbol','ticker')};
  if ([ix.date,ix.high,ix.low,ix.close].some(x=>x<0)) throw Error('חסרות עמודות Date, High, Low, Close');
  const rows=[];
  for(const line of lines.slice(1)) {
    const c=csvRow(line);const date=parseDate(c[ix.date]),open=ix.open<0?null:number(c[ix.open]),high=number(c[ix.high]),low=number(c[ix.low]),close=number(c[ix.close]),volume=ix.volume<0?null:number(c[ix.volume]),ticker=ix.ticker<0?null:String(c[ix.ticker]||'').trim().toUpperCase().replace(/[^A-Z0-9:._-]/g,'');
    if(!includeInvalid&&(!date||![high,low,close].every(Number.isFinite)||low<=0||high<low||close<low||close>high||open!==null&&(!Number.isFinite(open)||open<low||open>high))) continue;
    rows.push({date,open,high,low,close,volume:Number.isFinite(volume)&&volume>=0?volume:null,ticker});
  }
  rows.sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  if (!deduplicate) return rows;
  const uniq=new Map();for(const row of rows){const prior=uniq.get(row.date);if(prior&&['open','high','low','close','volume'].some(k=>prior[k]!==row[k]))throw new CandleQualityError('נמצאו נרות סותרים לאותו תאריך: '+row.date+'. החישוב נעצר.',{status:'conflict',conflictDates:[row.date]});uniq.set(row.date,row);}
  return [...uniq.values()];
}
const average=arr=>arr.reduce((a,b)=>a+b,0)/arr.length;
const round=x=>Math.round(x*10000)/10000;
export function analyze(bars,options={}) {
  // HLC-only arithmetic remains supported; application ingestion requires OHLC.
  const prepared=prepareAnalysisCandles(bars,{requireOpen:false,...options});bars=prepared.bars;
  if(!Array.isArray(bars)||!bars.length) throw Error('נדרש לפחות נר תקין אחד לחישוב');
  const last=bars.at(-1),previous=bars.slice(0,-1);
  const sma20=bars.length>=20?average(bars.slice(-20).map(x=>x.close)):null;
  const sma150=bars.length>=150?average(bars.slice(-150).map(x=>x.close)):null;
  const prevHigh20=previous.length>=20?Math.max(...previous.slice(-20).map(x=>x.high)):null;
  const trs=bars.slice(1).map((x,i)=>Math.max(x.high-x.low,Math.abs(x.high-bars[i].close),Math.abs(x.low-bars[i].close)));
  let atr14=null;
  if(trs.length>=14) {
    atr14=average(trs.slice(0,14));
    for(const tr of trs.slice(14)) atr14=(atr14*13+tr)/14;
  }
  const prevVol=previous.slice(-20).map(x=>x.volume);
  const volumeRatio=Number.isFinite(last.volume)&&prevVol.length===20&&prevVol.every(Number.isFinite)&&average(prevVol)>0?last.volume/average(prevVol):null;
  return {date:last.date,close:round(last.close),bars:bars.length,sma20:sma20===null?null:round(sma20),sma150:sma150===null?null:round(sma150),atr14:atr14===null?null:round(atr14),atrPercent:atr14===null?null:round(atr14/last.close*100),prior20DayHigh:prevHigh20===null?null:round(prevHigh20),aboveMA20:sma20===null?null:last.close>sma20,aboveMA150:sma150===null?null:last.close>sma150,breakout20:prevHigh20===null?null:last.close>prevHigh20,volumeRatio:volumeRatio===null?null:round(volumeRatio),indicatorAvailability:indicatorAvailability(bars.length),...(prepared.quality?{dataQuality:prepared.quality}:{})};
}
