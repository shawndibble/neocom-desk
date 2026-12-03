# Scope decisions — A bought blueprint original can be spread over N jobs

_Recorded 2026-12-03._

- **A Build Plan can charge a blueprint original it has to buy at its price divided by N jobs** (`originalSpreadJobs`, Edit setup → Pricing → "Spread a bought original over"). Asked for by a reaction builder: every reaction formula is an original, so a plan charged the whole formula to one job the pilot will run many times. Opt-in per plan. Blank or 1 means the full price, as before. Amends `20260928-190615` ("the whole price counts, even for a BPO that would outlive this plan") only for plans that set it.
- **One N per plan covers every original it buys**, the top-level blueprint and any formula or BPO a sub-build needs.
- **Only originals (unlimited runs) are spread, never copies.** A copy is used up by its runs, which the plan already counts (`20261014-172623`). Market and contract originals are both spread. Community Offers are already free.
- **The spread is part of the price, applied where tier selection prices an original**, so tier choice, the plan's blueprint row, its total, its make-or-buy verdicts and the Build Group rollup all charge the same share. A cheaper spread original can now beat a copy in tier selection, which is intended.
- **A price picked in the Blueprint Acquisition modal or typed on the row is spread too, when the line is an original.** Both are the original's full price. Amends the per-copy override bullet of `20261014-172623` for originals on plans that spread. The modal itself still lists full ISK.
- **A modal pick records whether it was an original** (`acquisitionTierOverride.original`: market orders and contract originals are; contract and LP copies are not), and the tier keeps only offers of that kind. Without it a copy and a cheaper spread original at the same ME/TE could swap, and a picked copy was divided by N. Picks saved before this have no flag and match as before.
- **The row's price editor opens at the original's full price** when the plan spreads it, though the row shows the share: what the pilot types is what they pay for the blueprint, and the plan divides it. Editing the share would have divided it twice.
- **Not carried to new plans.** A spread describes one purchase the pilot expects to reuse, not how they price every plan.
- **Out of scope:** a Build Group whose members set different spreads is charged by whichever member claims the original first. Owned originals are free, so the spread never applies to them.
