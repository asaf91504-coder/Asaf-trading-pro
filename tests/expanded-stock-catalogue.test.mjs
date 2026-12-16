import test from 'node:test';
import assert from 'node:assert/strict';
import {usChatStocks,israelChatStocks,chatStockCatalogueMetadata as metadata} from '../chat-stock-catalogue.mjs';
import {assetIdentity,searchAssets,resolveAssetQuery,assetKindLabel} from '../asset-search.mjs';
import {questionAssetResolution as resolve,sameChatAsset,stockDiscoveryIntent} from '../chat-asset-intent.mjs';
import {approvedChartSymbols,approvedMarketSymbols,marketSelection} from '../server/market-feed.mjs';
import {publicMarketResearchEligible,publicMarketFreshIntent} from '../chat-public-research-intent.mjs';
import chat from '../netlify/functions/free-chat.mjs';
import {fixture,seed,request,env as identityEnv} from './identity-fixture.mjs';

test('the catalogue contains 7,500 named US equities and 1,000 distinct Israeli securities with honest instrument types',()=>{
 assert.equal(usChatStocks.length,7500);assert.equal(israelChatStocks.length,1000);
 for(const list of [usChatStocks,israelChatStocks]){
  assert.equal(new Set(list.map(a=>a.symbol)).size,list.length);
  for(const asset of list){assert.ok(asset.name.trim()&&asset.name!==asset.symbol);assert.ok(asset.exchange&&asset.currency);assert.ok(!Object.hasOwn(asset,'price'));}
 }
 assert.equal(israelChatStocks.filter(a=>a.type==='bond').length,82);
 assert.equal(israelChatStocks.filter(a=>a.instrumentType==='ETF').length,354);
 assert.equal(israelChatStocks.filter(a=>a.type==='stock'&&a.instrumentType!=='ETF').length,564);
 assert.equal(metadata.counts.US,7500);assert.equal(metadata.counts.IL,1000);
 assert.equal(metadata.usExchanges.OTC,1352);assert.equal(metadata.retrievedAt,'2026-12-15');
 assert.ok(metadata.sources.US.startsWith('https://api.twelvedata.com/'));
});

test('every registered identity resolves by its precise exchange symbol without making up an asset',()=>{
 for(const asset of [...usChatStocks,...israelChatStocks]){
  const symbol=asset.market==='US'?asset.exchange+':'+asset.symbol:asset.symbol;
  const result=resolve('מה דעתך על '+symbol+'?');
  assert.equal(result.status,'resolved',symbol+': '+JSON.stringify(result));
  assert.equal(sameChatAsset(result.symbol,asset.symbol),true,symbol);
  assert.equal(assetIdentity(symbol)?.name,assetIdentity(asset.symbol)?.name,symbol);
 }
 assert.equal(resolve('מה דעתך על TASE:ZZZZZZZZZ?').status,'unknown');
});

test('new company names, Hebrew aliases and duplicate share classes select the correct company or request clarification',()=>{
 for(const [q,symbol] of [['What about Rocket Lab?','RKLB'],['מה קורה עם Ford Motor?','F'],['מה דעתך על לאומי?','TASE:LUMI'],['מה דעתך על בנק הפועלים?','TASE:POLI'],['מה דעתך על טבע?','TASE:TEVA'],['מה דעתך על פרטנר?','TASE:PTNR'],['מה דעתך על ישרוטל?','TASE:ISRO'],['מה דעתך על שופרסל?','TASE:SAE']])assert.equal(resolve(q).symbol,symbol,q);
 assert.equal(resolve('Analyze Berkshire Hathaway').status,'ambiguous');
 assert.equal(resolve('מה דעתך על אג״ח לאומי?').status,'ambiguous');
 assert.equal(sameChatAsset('NYSE:TEVA','TASE:TEVA'),false);
 assert.equal(sameChatAsset('TLV:LUMI','TASE:LUMI'),true);
 assert.equal(resolve('מה דעתך על TEVA בארה״ב?').symbol,'TEVA');
 assert.equal(resolve('מה דעתך על NICE בישראל?').symbol,'TASE:NICE');
});

test('search keeps unavailable Israeli identities visible, with bonds and ETFs explicitly classified',()=>{
 const leumi=searchAssets('לאומי','all',['AAPL']);assert.equal(leumi[0].symbol,'TASE:LUMI');
 assert.equal(resolveAssetQuery('בנק לאומי'),'TASE:LUMI');
 assert.equal(resolveAssetQuery('TASE:TEVA'),'TASE:TEVA');
 assert.equal(assetIdentity('NYSE:TEVA').market,'US');assert.equal(assetIdentity('TASE:TEVA').market,'IL');
 const bonds=searchAssets('','bond',null,{limit:10000});assert.equal(bonds.length,82);assert.ok(bonds.every(a=>a.type==='bond'));
 for(const language of ['he','en','es','fr','de','pt','ru','ar','zh','ja'])assert.ok(assetKindLabel(bonds[0],language));
 assert.equal(assetKindLabel(israelChatStocks.find(a=>a.instrumentType==='ETF'),'he'),'קרן סל');
});

test('US chart coverage expands without changing scanner size, quotas or enabling a Tel Aviv price feed',()=>{
 const env={ASAF_MARKET_ALLOWED_SYMBOLS:'AAPL,MSFT'};
 assert.deepEqual(approvedMarketSymbols(env),['AAPL','MSFT']);
 const allowed=new Set(approvedChartSymbols(env));assert.ok(usChatStocks.every(a=>allowed.has(a.symbol)));
 assert.equal(marketSelection('NASDAQ:RKLB','1day',env).symbol,'RKLB');
 assert.throws(()=>marketSelection('TASE:TEVA','1day',env));
 assert.ok(!allowed.has('TASE:TEVA'));
 for(const question of ['מה דעתך על טבע?','TASE:LUMI','מה דעתך על TASE:ANLT.F1?']){
  assert.equal(publicMarketResearchEligible(question),true,question);assert.equal(publicMarketFreshIntent(question),true,question);
 }
 assert.equal(publicMarketResearchEligible('איפה הכניסה והסטופ של לאומי?'),false);
 const israeliScan=stockDiscoveryIntent('תן לי 3 מניות ישראליות ללונג');assert.equal(israeliScan.market,'IL');assert.equal(israeliScan.unsupportedCriteria,true);
});

test('Israeli research sends one identified security to public search and never sends an unrelated US snapshot',async()=>{
 const oldEnv=process.env,oldFetch=globalThis.fetch,state=fixture(),id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',owner=seed(state,'owner@example.test',id),queries=[];
 process.env={...identityEnv,ASAF_REDIS_REST_URL:'https://fixture.upstash.io',ASAF_CHAT_OWNER_MEMBER_ID:id,ASAF_ADMIN_MEMBER_IDS:id,ASAF_AI_PROVIDER:'openai',ASAF_OPENAI_ENABLED:'true',OPENAI_API_KEY:'mock',ASAF_OWNER_OPENAI_WEB_PILOT_APPROVED:'true',ASAF_OWNER_OPENAI_WEB_PILOT_TOTAL:'10'};
 globalThis.fetch=async(url,init)=>{
  const body=JSON.parse(init.body);
  if(url==='https://fixture.upstash.io'){if(body[0]==='EVAL'&&body[1].includes('owner-chat-burst'))return Response.json({result:1});return Response.json({result:await state.run(body)});}
  assert.equal(url,'https://api.openai.com/v1/responses');assert.ok(body.tools);queries.push(body);
  return Response.json({status:'completed',output:[{type:'web_search_call',status:'completed'},{type:'message',role:'assistant',content:[{type:'output_text',text:'The issuer publishes current company reports.',annotations:[{type:'url_citation',start_index:0,end_index:10,url:'https://maya.tase.co.il/he/reports/companies',title:'MAYA'}]}]}]});
 };
 try{
  const response=await chat(request('free-chat',{message:'מה דעתך על טבע?',language:'he',symbol:'AAPL',source:'Twelve Data',useServerMarket:true,bars:[{close:'PRIVATE_PRICE_MARKER'}],chartToolReceipt:'PRIVATE_RECEIPT_MARKER',history:[{role:'assistant',content:'PRIVATE_HISTORY_MARKER'}]},owner.cookie));
  const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));assert.equal(queries.length,1);
  assert.match(queries[0].input,/TASE:TEVA/);assert.match(queries[0].input,/Teva Pharmaceutical/);assert.match(queries[0].input,/XTAE, Israel/);
  assert.doesNotMatch(JSON.stringify(queries),/PRIVATE_|AAPL|Twelve Data/);
  assert.match(queries[0].instructions,/MAYA or MAGNA/);
  assert.deepEqual(queries[0].tools[0].filters,{blocked_domains:['tradingview.com']});
  const privateMixed=await chat(request('free-chat',{message:'מה היו תוצאות TASE:TEVA ב Q3 2026? קניתי 73 מניות בעלות של 4220 שקל.',language:'he'},owner.cookie));
  assert.equal(privateMixed.status,200); assert.equal(queries.length,2);
  assert.match(queries.at(-1).input,/filings and financial results for Q3 2026/);
  assert.doesNotMatch(JSON.stringify(queries.at(-1)),/73|4220|קניתי/);

  const blocked=await chat(request('free-chat',{message:'איפה הכניסה והסטופ של לאומי?',language:'he',symbol:'AAPL'},owner.cookie));
  assert.equal(blocked.status,422);assert.equal((await blocked.json()).code,'market_data_coverage_unavailable');assert.equal(queries.length,2);
  const unsupported=await chat(request('free-chat',{message:'תן לי 3 מניות ישראליות ללונג',language:'he'},owner.cookie));assert.equal(unsupported.status,422);assert.equal((await unsupported.json()).code,'scanner_market_unavailable');assert.equal(queries.length,2);
  for(const symbol of ['TASE:ANLT.F1','TASE:LUM.B402']){const researched=await chat(request('free-chat',{message:'מה דעתך על '+symbol+'?',language:'he'},owner.cookie));const body=await researched.json();assert.equal(researched.status,200,JSON.stringify(body));assert.ok(queries.at(-1).input.includes(symbol));}
 }finally{process.env=oldEnv;globalThis.fetch=oldFetch}
});
