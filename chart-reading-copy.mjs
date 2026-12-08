import {helpCopy} from './beginner-help-copy.mjs';
export function chartReadingLines(value,language='he'){
 if(!value||typeof value!=='object')return [];
 const copy=key=>helpCopy(key,language),direction=['up','down','flat'].includes(value.candleDirection)?value.candleDirection:'unknown';
 const relation=key=>['above','below','equal'].includes(value[key])?copy(value[key]):copy('shortHistory');
 const change=typeof value.changePercent==='number'&&Number.isFinite(value.changePercent)?new Intl.NumberFormat(language,{maximumFractionDigits:2,signDisplay:'exceptZero'}).format(value.changePercent)+'%':copy('unknown');
 const lines=[[copy('candleTitle'),copy(direction)],[copy('changeTitle'),change],[copy('maTitle')+'MA20',relation('ma20')],[copy('maTitle')+'MA150',relation('ma150')]];
 if(['higher','lower','same'].includes(value.volumeTrend))lines.push([copy('volumeTitle'),copy(value.volumeTrend)]);
 return lines;
}
