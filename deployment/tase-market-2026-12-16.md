# Israeli daily charts and price-unit normalization

The previous catalogue recognizes Israeli securities but routes them to company
research only. This change adds a separate Twelve Data TASE daily-chart adapter
and completes the daily task: consistent agorot/shekel units and USD thresholds.

## Result

- Qualified TASE/TLV requests retain `TASE:SYMBOL` throughout the request, cache,
  image and UI. The US listing with the same ticker cannot supply their chart.
- The provider request specifies Israel, TASE, daily bars and Asia/Jerusalem.
  Its response must identify XTAE and the requested symbol/timeframe/timezone.
- The response's currency determines units: ILA OHLC is divided by100; ILS
  OHLC stays unchanged. Indicators and annotations use those normalized bars.
  The PNG displays the last completed close, ILS and the bar date. Server PNGs
  preserve the existing no-raw-series delivery policy.
- Daily bars exclude today's Jerusalem date. No intraday or realtime claim.
- Stocks, REITs, partnerships and ILS-priced ETFs are eligible to request a
  chart. Each provider request checks actual availability. Bonds retain
  reference/research access; a stock-price adapter cannot infer percent-of-par.
- Bank of Israel USD/ILS is cached, with its publication and retrieval times.
  Missing or stale FX cannot approve the USD5 or USD1B stock filters. FX failure
  does not prevent an ILS chart. No guessed exchange rate is used.
- The daily task does not activate an Israeli scanner, fetch paid statistics,
  change the US scanner universe or expand provider budgets. Requests share
  existing provider-credit limits. Volume remains unconfirmed for Israel.
- Israel prices never go to an AI model under the existing US AI permission.

## Activation and remaining dependency

Code publication alone does not activate Israeli data. No account/plan change
or purchase has been made. Account configuration is not accessible through the
currently connected tools; the secure Netlify connection has been requested.

The provider's22November approval covers selected US data and static server
charts. It does not establish permission to redistribute Israeli data or send
it to AI. Check the connected business account's TASE entitlement and scope.

For an internally permitted owner check, retain the existing Twelve Data key,
auth/storage and confirmed provider budgets. Set `ASAF_TASE_ENABLED=true` and
`ASAF_TASE_DISPLAY_LICENSE_CONFIRMED=true` only after verifying that scope.
`ASAF_CHAT_OWNER_MEMBER_ID` must also be in `ASAF_ADMIN_MEMBER_IDS`.
Keep `ASAF_TASE_PUBLIC_LICENSE_CONFIRMED=false` until customer display is
explicitly permitted. Public permission and internal permission are separate.
There is no Israel AI enable flag in this change.

With authorized account access: verify TEVA, LUMI, POLI and an ILS ETF against
the provider's dated values and currency metadata. Confirm full TASE identity,
unit conversion, completed daily date, source attribution and PNG rendering.
An unavailable symbol is reported; it never falls back to US data. Inspect
`GET /.netlify/functions/public-market` signed in as owner for `tase.enabled`.
Roll back display by setting `ASAF_TASE_ENABLED=false`; do not remove US flags.

## Validation

Offline tests cover the daily acceptance examples, unknown/contradictory units,
freshness and direction of FX, bond/ETF exclusion from stock filters, isolated
listing identity, owner/public rights, EOD timezone, safe image response and
the separate AI gate. Synthetic data is test evidence, not a live quote check.

Provider references checked16December2026:

- https://twelvedata.com/exchanges/XTAE?group=core
- https://support.twelvedata.com/en/articles/12383853-why-are-some-securities-quoted-in-smaller-currency-units
- https://support.twelvedata.com/en/articles/12682324-end-of-day-eod-pricing-market-data
- https://www.boi.org.il/PublicApi/GetExchangeRates?asXml=false
