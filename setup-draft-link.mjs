const SYMBOL=/^(?:[A-Z0-9]{2,12}:)?[A-Z0-9][A-Z0-9.-]{0,19}$/;
function manualSetupSymbol(value){
 const symbol=typeof value==='string'?value.trim().toUpperCase():'';
 return SYMBOL.test(symbol)&&!symbol.startsWith('COINLORE:')?symbol:null;
}
export function setupDraftHref(symbol,canAuthor){
 const valid=manualSetupSymbol(symbol);
 return canAuthor===true&&valid?'/setups?draftSymbol='+encodeURIComponent(valid)+'#manualSetup':null;
}
export function setupDraftPrefill(href,canAuthor){
 if(canAuthor!==true||typeof href!=='string')return null;
 try{return manualSetupSymbol(new URL(href).searchParams.get('draftSymbol'))}catch{return null}
}
