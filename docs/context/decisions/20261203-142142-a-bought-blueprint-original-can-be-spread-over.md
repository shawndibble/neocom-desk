# Scope decisions — A bought blueprint original can be spread over N jobs

_Recorded 2026-12-03._

- **A Build Plan can charge a blueprint original it buys at its price divided by N jobs**, set per blueprint. Asked for by a reaction builder: every reaction formula is an original, so a plan charged the whole formula to one job the pilot will run many times. Blank or 1 means the full price, as before. Amends `20260928-190615` ("the whole price counts, even for a BPO that would outlive this plan") only for blueprints that set it.
- **Each blueprint has its own N** (`acquisitionTierOverride.spreadJobs` in the plan's Material Sourcing), set in the Blueprint Acquisition modal ("Spread this original over") once an original is picked there. One plan-wide N was tried first and dropped: a formula reused across dozens of jobs and a ship original reused for a handful can't share one number, and a plan buys both.
- **Only a picked original is spread.** No spread without a pick: the pilot chooses to buy an original they will reuse, and that pick is the moment to say how often. An original tier selection picks on its own is charged in full.
- **Only originals (unlimited runs) are spread, never copies.** A copy is used up by its runs, which the plan already counts (`20261014-172623`). Market and contract originals are both spread. Community Offers are already free.
- **The spread is part of the price**, so the plan's blueprint row, its total, its make-or-buy verdicts and the Build Group rollup all charge the same share. A price typed on the row is the original's full price and is spread too; the row's price editor opens at the full price though the row shows the share.
- **A modal pick records whether it was an original** (`acquisitionTierOverride.original`: market orders and contract originals are; contract and LP copies are not), and the tier keeps only offers of that kind, so a copy and a cheaper spread original at the same ME/TE can't swap. Picks saved before this have no flag and match as before. Picking another original of the same blueprint keeps the N typed.
- **Not carried to new plans**, as Material Sourcing isn't.
- **Out of scope:** a Build Group whose members set different spreads for one blueprint is charged by whichever member claims the original first. Owned originals are free, so the spread never applies to them.
