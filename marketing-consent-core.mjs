// Optional audience measurement is off unless both valid configuration and
// explicit, current consent exist. No user/account identifiers are accepted.
export const CONSENT_KEY = 'asaf_marketing_consent_v1';
export const CONSENT_LIFETIME = 180 * 24 * 60 * 60 * 1000;
export const DENIED = Object.freeze({ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied', analytics_storage:'denied'});
export const GRANTED = Object.freeze({...DENIED, ad_storage:'granted', ad_user_data:'granted', ad_personalization:'granted'});

export function marketingConfig(raw = {}) {
  const valid = (value, re) => typeof value==='string' && re.test(value) ? value : '';
  // Exactly one Google route, preferring a direct, product-scoped tag.
  const googleAds = valid(raw.googleAds, /^AW-\d{5,20}$/);
  const googleAnalytics = googleAds ? '' : valid(raw.googleAnalytics, /^G-[A-Z0-9]{5,20}$/);
  const tagManager = googleAds || googleAnalytics ? '' : valid(raw.tagManager, /^GTM-[A-Z0-9]{4,20}$/);
  return {googleAds, googleAnalytics, tagManager, metaPixel:valid(raw.metaPixel, /^\d{5,25}$/)};
}
export function configKey(raw) {
  const {googleAds,googleAnalytics,tagManager,metaPixel}=marketingConfig(raw);
  return [googleAds,googleAnalytics,tagManager,metaPixel].filter(Boolean).join('|');
}
export function consentRecord(choice, raw, now=Date.now()) {
  return {version:1, choice:choice==='allow'?'allow':'deny', providers:configKey(raw), at:now};
}
export function storedConsent(storage, raw, now=Date.now()) {
  try {
    const record=JSON.parse(storage.getItem(CONSENT_KEY));
    if (!record || record.version!==1 || !['allow','deny'].includes(record.choice) ||
        !Number.isFinite(record.at) || record.at>now || now-record.at>=CONSENT_LIFETIME ||
        record.providers!==configKey(raw)) return null;
    return record.choice;
  } catch {return null;}
}
// Only the public educational landing page, never the workspace, login,
// checkout, journal, chat or dedicated calculator. Avoid arbitrary URL values.
export function eligibleMarketingPage(location) {
  if(location.protocol!=='https:' || !['asafpro.com','www.asafpro.com'].includes(location.hostname))return false;
  if(!['/guide','/guide/','/guide/index.html'].includes(location.pathname) || location.hash)return false;
  return [...new URLSearchParams(location.search).entries()].every(([key,value])=>
    /^(utm_(source|medium|campaign|content|term)|gclid|gbraid|wbraid|fbclid)$/.test(key) &&
    /^[a-zA-Z0-9_.-]{1,180}$/.test(value));
}
export function canLoadMarketing({config,choice,location,gpc=false}) {
  return !!configKey(config) && choice==='allow' && !gpc && eligibleMarketingPage(location);
}
export function advertisingCookieNames(cookieString) {
  return String(cookieString||'').split(';').map(s=>s.split('=')[0].trim())
    .filter(n=>/^(?:_fbp|_fbc|_gcl_[a-zA-Z0-9_]+|_ga|_ga_[a-zA-Z0-9_]+)$/.test(n));
}
