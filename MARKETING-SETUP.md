# ASAF Pro — consent-first remarketing
This change does not start a campaign, incur advertising spend, or send data while unconfigured. 
The public guide at /guide/ is the only tagged surface. The account, research workspace, personal journal, risk-calculator page, payment and sign-in must not load advertising scripts. Cookie settings are available on the main site, guide, pricing, dedicated calculator and privacy page. 

## Connect verified advertising accounts
Confirm ownership of the correct ASAF Pro advertising accounts and obtain the public Google Ads tag ID (AW-…) or a reviewed Tag Manager container ID (GTM-…), and the Meta Pixel/dataset ID, if applicable. Never put advertising access tokens or credentials in public source. In Netlify production build environment:
- ASAF_GOOGLE_ADS_TAG_ID: actual Google Ads public tag ID (direct tag).
- ASAF_GOOGLE_ANALYTICS_ID: verified public GA4 measurement ID (G-…). Direct Google-only measurement on the public guide, after consent. Enhanced measurement, automatic event detection and user-provided data capabilities must be disabled in Google; no ads personalization or Ads delivery is enabled by this route.
- ASAF_GTM_CONTAINER_ID: optional alternative to direct Google Ads/Analytics tags; the container must be reviewed for Consent Mode and have only the intended public landing page tag. Configure only one Google route.
- ASAF_META_PIXEL_ID: actual Meta Pixel ID attached to the correct business.
- ASAF_GOOGLE_ANALYTICS_ENABLED: true only after verifying GA4 ownership and the remote privacy settings. This flag does not enable advertising tags.
- ASAF_MARKETING_ENABLED: true only after verifying the advertising IDs and account/privacy settings.
Build-time config validates and publishes only public IDs; non-production environments never load advertising tags. The default config contains no IDs. Disable Meta automatic advanced matching, automatic event detection and any partner/automatic setup that collects form fields; disable Google automatic user-provided data, enhanced conversions and unrelated tags. Do not configure tags that read the calculator, form input, account identifiers, queries, chat, or personal financial data.

## Verification before enabling campaigns
1. Open /guide/ on the live domain in a fresh browser. Before choosing and after rejecting, no advertising vendor scripts or requests should load.
2. With an advertising opt-in on the public guide, verify a single PageView/remarketing signal in Meta Test Events and Google Tag Assistant, or a GA4 page_view in Realtime, as applicable. Verify no personal or calculator properties. If using GTM, inspect the published container, its consent configuration, and tag triggers first.
3. Check app root, chat, journal, dedicated risk-calculator, billing and activation: no advertising tag loads, irrespective of consent.
4. Withdraw in cookie settings, verify advertising-cookie cleanup and absence of tags after reload. Verify cross-tab withdrawals, consent expiry and GPC. Confirm the site works when storage/ad scripts are blocked.
5. Build a consented site visitor audience in the ad platforms. Accounts and ads must satisfy the appropriate financial advertising/personalization rules. Do not target users based on financial hardship, account or personal investment data. Existing Instagram interactions require an eligible Meta audience separately. A campaign and adequate audience size are required for delivery; don't launch or change spend without instruction.

Registration and purchase conversion events are intentionally not sent to third parties. A separate privacy-reviewed implementation using confirmed server-side registration and payment outcomes would be needed to measure them without exposing account or payment details. A checkout click must never be treated as a completed purchase.
