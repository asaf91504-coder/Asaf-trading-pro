import {writeFile} from 'node:fs/promises';
import {marketingConfig} from '../marketing-consent-core.mjs';
// IDs are PUBLIC tag identifiers, not API tokens. Nothing else from env is emitted.
// GA4 activation is independent of the advertising switch, so it cannot enable
// a dormant Google Ads, GTM or Meta configuration.
const production=process.env.CONTEXT==='production';
const ads=production && process.env.ASAF_MARKETING_ENABLED==='true';
const analytics=production && process.env.ASAF_GOOGLE_ANALYTICS_ENABLED==='true';
const config=marketingConfig({
  googleAds:ads?process.env.ASAF_GOOGLE_ADS_TAG_ID:'',
  googleAnalytics:analytics?process.env.ASAF_GOOGLE_ANALYTICS_ID:'',
  tagManager:ads?process.env.ASAF_GTM_CONTAINER_ID:'',
  metaPixel:ads?process.env.ASAF_META_PIXEL_ID:''
});
await writeFile(new URL('../marketing-config.mjs',import.meta.url),
  '// Generated public marketing identifiers; no credentials.\nexport default Object.freeze('+JSON.stringify(config)+');\n');
console.log('Optional marketing configured: '+(Object.values(config).some(Boolean)?'yes':'no'));
