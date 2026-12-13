# Scope decisions — Popular fits are priced at the fittings hub, not zKillboard value

_Recorded 2026-12-13._

- **A Popular fit row shows what the opened fit would cost, not what was lost.** Same items, fittings Page hub and Price Percent as the fit's Price panel and Appraisal, so the two figures match. zKillboard's `fittedValue`/`totalValue` is no longer read for these rows. A partial total is marked "≥" and sorts last under Cheapest, as it is only a floor.
- **A loss row links its killmails.** An underlined "Killmail" text button (not the row's title, which stays the fit) opens the newest loss of the group, with Newer / Older stepping; only the killmail on screen is read. Its loss summary is priced at the fittings hub and Price Percent, so it does not disagree with the row; pilot lookups and Wallet insurance keep Jita.
