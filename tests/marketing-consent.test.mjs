import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CONSENT_KEY,CONSENT_LIFETIME,marketingConfig,consentRecord,storedConsent,canLoadMarketing,eligibleMarketingPage,advertisingCookieNames} from '../marketing-consent-core.mjs';
import {enableMarketing,revokeMarketing} from '../marketing-tags.mjs';
const config={googleAds:'AW-123456789',metaPixel:'123456789012345'};
const page=new URL('https://asafpro.com/guide/');
test('marketing defaults off, invalid identifiers fail closed and Google routes never duplicate',()=>{
 assert.deepEqual(marketingConfig({googleAds:'a',metaPixel:'abc',tagManager:'bad'}),{googleAds:'',googleAnalytics:'',tagManager:'',metaPixel:''});
 assert.equal(marketingConfig({...config,tagManager:'GTM-ABCDE'}).tagManager,'');
 assert.equal(marketingConfig({...config,googleAnalytics:'G-ABCDEF12'}).googleAnalytics,'');
 assert.equal(marketingConfig({googleAnalytics:'G-ABCDEF12',tagManager:'GTM-ABCDE'}).tagManager,'');
 assert.equal(marketingConfig({googleAnalytics:'G-!INVALID'}).googleAnalytics,'');
 for(const choice of [null,'deny','allow'])assert.equal(canLoadMarketing({config:{},choice,location:page}),false);
});
test('consent must be current and scoped to the same configured vendors',()=>{
 const now=1800000000000,record=consentRecord('allow',config,now);
 const storage={getItem:key=>key===CONSENT_KEY?JSON.stringify(record):null};
 assert.equal(storedConsent(storage,config,now+1),'allow');
 assert.equal(storedConsent(storage,config,now+CONSENT_LIFETIME),null);
 assert.equal(storedConsent(storage,{...config,metaPixel:''},now+1),null);
 assert.equal(storedConsent({getItem(){throw Error('blocked')}},config),null);
});
test('only explicitly consented public guide visits are eligible',()=>{
 assert.equal(canLoadMarketing({config,choice:'allow',location:page}),true);
 assert.equal(canLoadMarketing({config,choice:null,location:page}),false);
 assert.equal(canLoadMarketing({config,choice:'deny',location:page}),false);
 assert.equal(canLoadMarketing({config,choice:'allow',location:page,gpc:true}),false);
 for(const url of ['https://asafpro.com/','https://asafpro.com/?tab=chat&symbol=MU','https://asafpro.com/journal.html','https://asafpro.com/subscription','https://asafpro.com/risk-calculator/','https://asafpro.com/guide/?token=private','https://asafpro.com/guide/?utm_source=abc%40mail.com','https://asafpro.com/guide/#account','https://preview.netlify.app/guide/'])assert.equal(eligibleMarketingPage(new URL(url)),false,url);
 assert.equal(eligibleMarketingPage(new URL('https://asafpro.com/guide/?utm_source=instagram')),true);
});
test('blocked state never attaches network scripts; allow loads only configured vendors and revocation updates them',()=>{
 const scripts=[],doc={referrer:'',createElement:()=>({}),head:{append:el=>scripts.push(el.src)}},win={location:page,navigator:{}};
 assert.equal(enableMarketing(win,doc,config,'deny'),false);assert.deepEqual(scripts,[]);
 assert.equal(enableMarketing(win,{...doc,referrer:'https://asafpro.com/?symbol=MU'},config,'allow'),false);
 assert.equal(enableMarketing(win,doc,config,'allow'),true);
 assert.deepEqual(scripts,['https://www.googletagmanager.com/gtag/js?id=AW-123456789','https://connect.facebook.net/en_US/fbevents.js']);
 assert.deepEqual(Array.from(win.dataLayer[0]).slice(0,2),['consent','default']);
 assert.equal(win.dataLayer[0][2].ad_personalization,'denied');
 assert.equal(win.dataLayer[1][2].ad_personalization,'granted');
 assert.deepEqual(Array.from(win.fbq.queue.at(-1)),['trackSingle',config.metaPixel,'PageView']);
 revokeMarketing(win);
 assert.equal(win.dataLayer.at(-1)[2].ad_personalization,'denied');assert.deepEqual(Array.from(win.fbq.queue.at(-1)),['consent','revoke']);
});
test('GA4 direct route emits a single canonical page_view with analytics consent only',()=>{
 const ga={googleAnalytics:'G-ABCDEF12'};
 const scripts=[],doc={referrer:'',createElement:()=>({}),head:{append:el=>scripts.push(el.src)}},win={location:page,navigator:{}};
 assert.equal(enableMarketing(win,doc,ga,'deny'),false);
 assert.equal(enableMarketing(win,doc,ga,null),false);
 assert.deepEqual(scripts,[]);
 assert.equal(enableMarketing(win,doc,ga,'allow'),true);
 assert.deepEqual(scripts,['https://www.googletagmanager.com/gtag/js?id=G-ABCDEF12']);
 assert.deepEqual(win.dataLayer[1][2],{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'});
 const config=win.dataLayer.find(x=>x[0]==='config');
 assert.equal(config[2].send_page_view,false); assert.equal(config[2].allow_google_signals,false); assert.equal(config[2].allow_ad_personalization_signals,false);
 assert.deepEqual(Array.from(win.dataLayer.filter(x=>x[0]==='event')[0]),['event','page_view',{send_to:ga.googleAnalytics,page_location:'https://asafpro.com/guide/',page_referrer:''}]);
 assert.equal(win.dataLayer.filter(x=>x[0]==='event').length,1);
 revokeMarketing(win); assert.equal(win.dataLayer.at(-1)[2].analytics_storage,'denied');
});
test('withdrawal removes only recognized advertising and analytics cookies, not auth or account data',()=>{
 assert.deepEqual(advertisingCookieNames('_fbp=x; _fbc=y; _gcl_au=z; _ga=z; _ga_ABC123=a; asaf_session=private; oauth_state=a'),['_fbp','_fbc','_gcl_au','_ga','_ga_ABC123']);
});
test('main, guide, pricing, risk and privacy provide accessible settings',()=>{
 for(const path of ['index.html','guide/index.html','subscription.html','risk-calculator/index.html','data-privacy.html']){
  const html=readFileSync(new URL('../'+path,import.meta.url),'utf8');
  assert.match(html,/data-marketing-settings/);assert.match(html,/src="\/marketing-consent.mjs"/);
  assert.doesNotMatch(html,/googletagmanager\.com|connect\.facebook\.net/);
 }
});
