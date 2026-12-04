# Scope decisions — Plan setup opens in a side panel

_Recorded 2026-12-03._

- **"Edit setup" opens a Build Plan's controls in a right `SlideOver` ("Plan setup") instead of folding them open in the verdict hero.** The folded form had grown to three groups and pushed the materials off screen. The owner approved the mockup (`docs/design/mockups/plan-setup-sidebar/`). The panel is non-modal on desktop, so the plan's figures move as a setting changes; from 80rem the page makes room only for the part of it the panel would cover, so a wide screen with space beside the page does not move, and on a phone it is a full-height sheet.
- **The setup strip stays as it was**, facts plus "Edit setup". Only what the link opens changed; there is no "Hide setup" any more, since the panel has its own close.
- **Three sections, each repeating its current value at the right of its heading**: Build at (build location search with Override, rigs, tax, trade hub), Reactions at (manufacturing plans only) and Prices (material price basis, material price %, sale price). The values use the strip's own wording (`planSetupSummary.ts`), so the two read the same. The fields themselves are unchanged.
- **It opens at the section that was asked for**: Edit setup opens at Build at, the reaction location line at Reactions at.
- **No "New plans start with these." line**, though the mockup showed one: only some settings carry to a new plan (build location and trade hub unless Settings fixes them, price basis and %), and reactions and sale price never do, so one line per section would be wrong.
- **The trade hub stays under Build at**, beside the location fields it has always sat with, and the Prices heading shows only the price basis and percent.
