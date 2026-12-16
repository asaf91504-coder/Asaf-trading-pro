import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CONSENT_KEY,CONSENT_LIFETIME,marketingConfig,consentRecord,storedConsent,canLoadMarketing,eligibleMarketingPage,advertisingCookieNames} from '../marketing-consent-core.mjs';
import {enableMarketing,revokeMarketing} from '../marketing-tags.mjs';
const config={googleAds:'AW-123456789',metaPixel:'123456789012345'};
const page=new URL('https://asafpro.com/guide/');
test('marketing defaults off, invalid identifiers fail closed and Google routes never duplicate',()=>{
 assert.deepEqual(marketingConfig({googleAds:'a',metaPixel:'abc',tagManager:'bad'}),{googleAds:'',tagManager:'',metaPixel:''});
 assert.equal(marketingConfig({...config,tagManager:'GTM-ABCDE'}).tagManager,'');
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
test('withdrawal removes only recognized advertising cookies, not auth or account data',()=>{
 assert.deepEqual(advertisingCookieNames('_fbp=x; _fbc=y; _gcl_au=z; asaf_session=private; oauth_state=a'),['_fbp','_fbc','_gcl_au']);
});
test('main, guide, pricing, risk and privacy provide accessible settings',()=>{
 for(const path of ['index.html','guide/index.html','subscription.html','risk-calculator/index.html','data-privacy.html']){
  const html=readFileSync(new URL('../'+path,import.meta.url),'utf8');
  assert.match(html,/data-marketing-settings/);assert.match(html,/src="\/marketing-consent.mjs"/);
  assert.doesNotMatch(html,/googletagmanager\.com|connect\.facebook\.net/);
 }
});
