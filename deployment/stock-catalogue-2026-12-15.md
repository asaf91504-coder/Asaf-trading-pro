# Expanded chat security identities — 15 December 2026

The reference registry adds 7,500 distinct named US equity listings and 1,000 distinct named TASE securities. The US selection prioritizes exchange listings and includes 1,352 OTC equities. The Israeli selection contains 564 equity references (535 ordinary shares, 9 REITs and 20 partnerships), 354 ETFs and 82 bonds. It does not claim that Israel has 1,000 ordinary shares. Existing index catalogue identities remain available.

The importer reads public provider reference responses, rejects missing/placeholder names and non-equity instruments from the US pool, and records date, source and classification counts. Israeli bonds require a `.B` series symbol and explicit debt language in the name because the provider's stock endpoint sometimes labels debt as common stock. ETFs come from its separate ETF directory. A dated reference identity is not proof of an active listing or current price. No raw price series, API keys, entitlement changes or new subscriptions are included.

Chat and search share the identities and Hebrew aliases. TASE symbols remain separate from US listings with the same ticker; ambiguous company names and share classes require clarification. Choosing a TASE result opens a chat draft. Israeli company/security questions use the existing authenticated public research path with a precise identity, without attaching a US chart, screenshot or unrelated conversation. Israeli chart/price requests and Israeli scanner requests report the missing market coverage before calling providers. No Tel Aviv quote feed is enabled.

The US chart catalogue expands to the new US identities under the existing source, subscription and usage gates. The scheduled scanner universe, 50-result cap, data permissions and provider quotas are unchanged.

Verification covers all 8,500 qualified identities, Hebrew names, share classes, cross-market ticker collisions, instrument labels, provider scope and end-to-end chat research with mocked providers. Publication remains pending explicit authorization to upload and publish to the existing GitHub repository.
