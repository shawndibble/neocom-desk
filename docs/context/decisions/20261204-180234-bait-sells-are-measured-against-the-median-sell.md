# Scope decisions — Bait sells are measured against the median sell, not the best sell

_Recorded 2026-12-04._

- **The bait flag measures a sell against the median sell of the loaded book.**
  This refines `20261010-172632-market-browser-hide-bait-sells-toggle.md`'s
  "10× the best sell". Measured against the best sell, one stray cheap order
  (a 7.91 ISK sell under a 45,000 ISK book) flagged every real order as bait.
  The median moves only when half the book is cheap or half is bait, so the
  threshold stays put while bait keeps standing out. The factor is still
  `SELL_OUTLIER_FACTOR` (10×).
- **Best Sell and Spread keep the real cheapest sell.** Only the flag, the
  Hide bait sells chip and the CSV "Likely bait" column change their reference.
  A suspiciously cheap sell is not flagged. That would be a separate low-side
  warning, not part of this change.
