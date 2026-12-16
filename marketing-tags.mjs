import {DENIED,GRANTED,marketingConfig,canLoadMarketing} from './marketing-consent-core.mjs';

export function enableMarketing(win, doc, raw, choice) {
  if(!canLoadMarketing({config:raw,choice,location:win.location,gpc:win.navigator?.globalPrivacyControl===true}))return false;
  // Meta's runtime can see document.referrer. Do not load after a private URL.
  if(doc.referrer){try{const previous=new URL(doc.referrer);if(previous.search||previous.hash)return false;}catch{return false;}}
  const config=marketingConfig(raw);
  const canonical='https://asafpro.com/guide/';
  const script=src=>{
    const element=doc.createElement('script');element.async=true;element.src=src;element.referrerPolicy='no-referrer';doc.head.append(element);
  };
  if(config.googleAds || config.googleAnalytics || config.tagManager){
    win.dataLayer=win.dataLayer||[];
    win.gtag=win.gtag||function(){win.dataLayer.push(arguments)};
    win.gtag('consent','default', {...DENIED});
    // GA4-only is measurement, not advertising activation. No ad-user data,
    // signals or personalized ads until separately reviewed and configured.
    win.gtag('consent','update', config.googleAnalytics ? {...DENIED,analytics_storage:'granted'} : {...GRANTED});
    win.gtag('set','ads_data_redaction',true);
    // No enhanced conversions, user-provided data or form values.
    if(config.googleAnalytics){
      win.gtag('js',new Date());
      win.gtag('config',config.googleAnalytics,{
        send_page_view:false,page_location:canonical,page_referrer:'',
        allow_google_signals:false,allow_ad_personalization_signals:false,
        allow_enhanced_conversions:false,cookie_expires:15552000,
        cookie_update:false,cookie_flags:'SameSite=Lax;Secure',cookie_path:'/guide'
      });
      win.gtag('event','page_view',{send_to:config.googleAnalytics,page_location:canonical,page_referrer:''});
      script('https://www.googletagmanager.com/gtag/js?id='+config.googleAnalytics);
    }else if(config.googleAds){
      win.gtag('js',new Date());
      win.gtag('config',config.googleAds,{page_location:canonical,allow_enhanced_conversions:false});
      script('https://www.googletagmanager.com/gtag/js?id='+config.googleAds);
    }else{
      // Install only an independently reviewed consent-aware container with a
      // single allowed page-view/remarketing trigger; no automatic form tags.
      win.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js',asaf_marketing_page:canonical});
      script('https://www.googletagmanager.com/gtm.js?id='+config.tagManager);
    }
  }
  if(config.metaPixel){
    // Standard Meta pixel queue. Disable automatic event collection; never use
    // advanced matching or attach user, portfolio, chat, or contact properties.
    if(!win.fbq){
      const q=function(){q.callMethod?q.callMethod.apply(q,arguments):q.queue.push(arguments)};
      q.push=q;q.loaded=true;q.version='2.0';q.queue=[];win.fbq=q;win._fbq=q;
    }
    win.fbq('consent','grant');
    win.fbq('set','autoConfig',false,config.metaPixel);
    win.fbq('init',config.metaPixel);
    win.fbq('trackSingle',config.metaPixel,'PageView');
    script('https://connect.facebook.net/en_US/fbevents.js');
  }
  return true;
}
export function revokeMarketing(win){
  if(typeof win.gtag==='function')win.gtag('consent','update',{...DENIED});
  if(typeof win.fbq==='function')win.fbq('consent','revoke');
}
