import {writeFile} from 'node:fs/promises';
import {marketingConfig} from '../marketing-consent-core.mjs';
// IDs are PUBLIC tag identifiers, not API tokens. Nothing else from env is emitted.
const config=marketingConfig(process.env.CONTEXT==='production' && process.env.ASAF_MARKETING_ENABLED==='true' ? {
  googleAds:process.env.ASAF_GOOGLE_ADS_TAG_ID,
  googleAnalytics:process.env.ASAF_GOOGLE_ANALYTICS_ID,
  tagManager:process.env.ASAF_GTM_CONTAINER_ID,
  metaPixel:process.env.ASAF_META_PIXEL_ID
}: {});
await writeFile(new URL('../marketing-config.mjs',import.meta.url),
  '// Generated public marketing identifiers; no credentials.\nexport default Object.freeze('+JSON.stringify(config)+');\n');
console.log('Optional marketing configured: '+(Object.values(config).some(Boolean)?'yes':'no'));
