# Research visuals

The scanner now summarizes its own received records with count cards and a
clickable heatmap. The same in-memory result appears on the overview page after
a scan. No additional provider calls, background refreshes, account storage or
AI requests are introduced. Each tile opens the existing scanner chart flow,
including its scan date, receipt and selected filters.

Daily change is computed on the server from two completed daily closes in the
same scanner snapshot. Only the derived percentage and previous date are added
to the existing allowlist. Old or incomplete records have an unknown change,
never a fabricated zero. Counts cover the scanned population; the displayed
tile count is explicit (50 in the scanner and 12 on the overview). Changed
filters clear the match count until re-screening. Logout clears the display.

Candidate cards expose a collapsed breakdown of MA20, MA150, ATR and relative
volume. Partial volume keeps its coverage label. Approved and review setup cards
have a separate collapsed breakdown of planned stop/target distances. It
supports both long and short scenarios, uses draft levels during review, and
shows an ATR multiple only when ATR is present. Existing approval, editing and
price-precision behavior stays under the original controller.

All components reuse the Night Violet theme tokens and system font. New labels
are localized in all ten interface languages. Percentages and symbols use bidi
isolation, buttons retain normal keyboard behavior, and missing values remain
explicit. The responsive layout uses two metric columns and three heatmap
columns on narrow screens.

Validation includes the offline test suite and browser checks of the real
workspace's empty state plus an isolated, explicitly fictional data fixture for
tile navigation, breakdowns, language changes, filter changes and clearing.
