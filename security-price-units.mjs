// Currency codes come from the provider response, never the ticker or magnitude.
// Twelve Data documents ILA as agorot, ILS as shekels. Bonds need a separate
// percent-of-par model and cannot participate in the equity price screen.
export function securityPriceUnits({currency,priceUnit,instrumentType}={}){
 if(instrumentType==='Bond'||priceUnit==='percent-of-par')return null;
 const definition={ILA:{currency:'ILS',sourcePriceUnit:'minor',priceScale:.01},ILS:{currency:'ILS',sourcePriceUnit:'major',priceScale:1},USD:{currency:'USD',sourcePriceUnit:'major',priceScale:1}}[currency];
 if(!definition||priceUnit&&priceUnit!==definition.sourcePriceUnit)return null;
 return {...definition,sourceCurrency:currency,priceUnit:'major'};
}
export function normalizeSecurityPrices(values,metadata){
 const units=securityPriceUnits(metadata);if(!units)throw Error('Unverified security price units');
 const result={...values};
 for(const key of ['open','high','low','close','sma20','sma150','atr14'])if(values[key]!==undefined&&values[key]!==null){if(!Number.isFinite(values[key])||values[key]<0)throw Error('Invalid price value');result[key]=values[key]*units.priceScale;}
 return {...result,...units};
}
export function verifiedUsdIls(fx,now=Date.now()){
 const age=now-Date.parse(fx?.asOf),receivedAge=now-Date.parse(fx?.receivedAt);
 return fx?.source==='Bank of Israel'&&fx.base==='USD'&&fx.quote==='ILS'&&Number.isFinite(fx.rate)&&fx.rate>0&&age>=0&&age<=7*86400000&&receivedAge>=0&&receivedAge<86400000;
}
export function priceInUsd(value,metadata,fx,now=Date.now()){
 if(!Number.isFinite(value)||value<0)return null;
 const units=securityPriceUnits(metadata);if(!units)return null;
 const major=value*units.priceScale;
 return units.currency==='USD'?major:verifiedUsdIls(fx,now)?major/fx.rate:null;
}
// This is evidence for the price/capitalization gates, not a complete setup.
// Volume, ATR and the directional pattern remain independent requirements.
export function screeningCurrencyEvidence(record,now=Date.now()){
 const israel=/^(?:TASE|TLV):/.test(record.symbol||'');
 const metadata={currency:record.currency??(israel?null:'USD'),priceUnit:record.priceUnit,instrumentType:record.instrumentType};
 const priceUsd=priceInUsd(record.summary?.close,metadata,record.fx,now),cap=record.fundamentals;
 const matching=cap?.symbol===(israel?record.symbol:String(record.symbol||'').split(':').at(-1));
 const age=now-Date.parse(cap?.receivedAt);
 const marketCapUsd=cap?.status==='available'&&cap.source==='Twelve Data'&&matching&&age>=0&&age<86400000&&Number.isFinite(cap.marketCap)&&cap.marketCap>0
  ?priceInUsd(cap.marketCap,{currency:cap.currency,instrumentType:record.instrumentType},record.fx,now):null;
 const isEquity=!israel&&!record.instrumentType||['Common Stock','REIT','Limited Partnership'].includes(record.instrumentType);
 return {priceUsd,marketCapUsd,isEquity,available:isEquity&&priceUsd!==null&&marketCapUsd!==null};
}
