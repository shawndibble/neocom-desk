# Scope decisions — Get the minerals dialog says Reprocess and reads your own ore

_Recorded 2026-12-18._

- **The Build Plan's ore dialog is "Get the minerals" and says Reprocess.** It covers owned ore as well as ore to buy, so "Buy ore instead" no longer describes it. This is the separate change that decision 20261206-140442 left Industry's wording for. Mining Tax and Assets still say refine.
- **It does not write the plan's Have.** Counting minerals as Have while the ore is still in the hangar would offer the same ore again against the smaller need. Once reprocessed, the minerals arrive in assets and the existing Have detection picks them up.
- **Its hub picker is for the dialog only.** It starts on the plan's hub, never changes the plan, and prices ore and minerals together so the comparison stays like for like. Both are raw order prices, never scaled by the Industry percent.
- **Owned ore follows the plan's stock locations.** No second stock picker.
