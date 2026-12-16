import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSecurityPrices,securityPriceUnits,priceInUsd,screeningCurrencyEvidence,verifiedUsdIls} from '../security-price-units.mjs';
import {bankOfIsraelUsdIls,readIsraelFx} from '../server/israel-fx.mjs';
import {screenResult,scanBars} from '../scanner-core.mjs';
import {reviewScannerMethodology} from '../server/asaf-methodology.mjs';
import {chartIndicators} from '../chart-indicators.mjs';
import {fixture,env} from './identity-fixture.mjs';
const now=Date.now(),asOf=new Date(now-86400000).toISOString(),fx={source:'Bank of Israel',base:'USD',quote:'ILS',rate:4,asOf,receivedAt:new Date(now).toISOString()};
const security={symbol:'TASE:LUMI',currency:'ILS',priceUnit:'major',instrumentType:'Common Stock',summary:{close:24,sma20:23,sma150:26,aboveMA20:true,aboveMA150:false,volumeRatio:2},bars:[],fx,fundamentals:{symbol:'TASE:LUMI',source:'Twelve Data',status:'available',currency:'ILS',marketCap:4e9,receivedAt:new Date(now).toISOString()}};
test('daily task: 1250 agorot are 12.50 shekels and 3.125 dollars, below the USD5 gate',()=>{
 const units=normalizeSecurityPrices({close:1250,sma20:1200,sma150:1500,atr14:100},{currency:'ILA',instrumentType:'Common Stock'});
 assert.equal(units.close,12.5);assert.equal(units.sma20,12);assert.equal(units.sma150,15);assert.equal(units.atr14,1);assert.equal(priceInUsd(1250,{currency:'ILA'},fx,now),3.125);
 const result=screenResult({...security,currency:'ILA',priceUnit:'minor',summary:{...security.summary,close:1250}},{minVolume:0});assert.equal(result.matches,false);assert.ok(result.reasons.some(r=>r.includes('מחיר אינו מעל')));
});
test('daily task: price24 ILS, MA20=23, MA150=26 passes price and MA20; exactly1B USD cap passes',()=>{
 assert.deepEqual(screeningCurrencyEvidence(security,now),{priceUsd:6,marketCapUsd:1e9,isEquity:true,available:true});
 assert.deepEqual(screenResult(security,{minMarketCap:1e9,minVolume:0}),{matches:true,reasons:[]});
 const review=reviewScannerMethodology(security,{now}).methodology;
 for(const key of ['price','marketCap','ma20'])assert.equal(review.checks.find(c=>c.key===key).passed,true,key);
 assert.equal(review.ma150Context,false);assert.equal(review.eligible,false,'Price/cap evidence alone is not a full setup');
});
test('missing, future, stale, reciprocal or unverified FX never approves an ILS price or cap',()=>{
 for(const invalid of [null,{...fx,source:'browser'},{...fx,base:'ILS',quote:'USD'},{...fx,rate:0},{...fx,asOf:new Date(now+86400000).toISOString()},{...fx,asOf:new Date(now-8*86400000).toISOString()},{...fx,receivedAt:new Date(now-86400000).toISOString()}]){
  assert.equal(verifiedUsdIls(invalid,now),false);const record={...security,fx:invalid};assert.equal(screeningCurrencyEvidence(record,now).available,false);assert.equal(screenResult(record,{minMarketCap:1e9,minVolume:0}).matches,false);
 }
});
test('bonds, ETFs, unknown units and unspecified Israeli currency do not pass the stock screen',()=>{
 for(const change of [{instrumentType:'Bond'},{instrumentType:'ETF'},{currency:null},{currency:'unknown'},{priceUnit:'percent-of-par'},{priceUnit:'minor'}])assert.equal(screenResult({...security,...change},{minVolume:0}).matches,false,JSON.stringify(change));
 assert.equal(securityPriceUnits({currency:'ILA',priceUnit:'major'}),null);
 assert.throws(()=>normalizeSecurityPrices({close:100},{currency:null}));
 assert.equal(screeningCurrencyEvidence({...security,fundamentals:{...security.fundamentals,symbol:'LUMI'}},now).marketCapUsd,null);
});
test('normalize OHLC once before computing MA and ATR; volume and ratios remain unchanged',()=>{
 const raw=Array.from({length:180},(_,i)=>({date:new Date(now-(181-i)*86400000).toISOString().slice(0,10),open:2400+i,high:2500+i,low:2300+i,close:2450+i,volume:10000+i}));
 const normalized=raw.map(bar=>{const out=normalizeSecurityPrices(bar,{currency:'ILA'});return {...bar,...Object.fromEntries(['open','high','low','close'].map(k=>[k,out[k]]))};});
 const rawIndicators=chartIndicators(raw),indicators=chartIndicators(normalized);
 assert.ok(Math.abs(rawIndicators.atr14.at(-1)/100-indicators.atr14.at(-1))<1e-10);
 const first=scanBars('TASE:LUMI',raw),second=scanBars('TASE:LUMI',normalized,{...security,barPolicy:'previous-daily-sessions',latestBarMayBePartial:false});
 assert.ok(Math.abs(first.summary.sma20/100-second.summary.sma20)<1e-10);assert.ok(Math.abs(first.summary.sma150/100-second.summary.sma150)<1e-10);
 assert.equal(second.currency,'ILS');assert.equal(second.priceUnit,'major');assert.equal(normalized.at(-1).volume,raw.at(-1).volume);
});
test('Bank of Israel parser requires one dated USD observation with unit1; caching does not redate it',async()=>{
 const response={exchangeRates:[{key:'USD',currentExchangeRate:4,unit:1,lastUpdate:asOf}]};assert.deepEqual(bankOfIsraelUsdIls(response,now),fx);
 for(const data of [{},{exchangeRates:[...response.exchangeRates,...response.exchangeRates]},{exchangeRates:[{...response.exchangeRates[0],unit:100}]},{exchangeRates:[{...response.exchangeRates[0],lastUpdate:null}]}])assert.equal(bankOfIsraelUsdIls(data,now),null);
 const state=fixture();let calls=0;const options={env,run:state.run,now,fetcher:async url=>{calls++;assert.equal(new URL(url).hostname,'www.boi.org.il');return Response.json(response);}};
 assert.deepEqual(await readIsraelFx(options),fx);assert.deepEqual(await readIsraelFx(options),fx);assert.equal(calls,1);
 assert.equal(await readIsraelFx({...options,run:async()=>{throw Error('offline')}}),null);
});
