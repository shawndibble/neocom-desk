# Scope decisions — Build Plan material price percent scales hub material prices

_Recorded 2026-12-03._

- **A Build Plan can price every material at a percent of its hub price** (`materialPricePct`, Edit setup → Pricing → "Material price %"). Asked for by a pilot who buys minerals about 10% under Jita and was keeping that in a spreadsheet, retyping each row's price on every plan. Absent, blank or 100 means today's price; values must be above 0 and at most 1000.
- **It scales the plan's one material price map after the depth-walk merge**, so a material large enough to walk the sell book and one that isn't are both at the same percent: never a basket at two bases under one label (`20260905-223106`). The map feeds cost lines, sub-build inputs, make-or-buy verdicts, Build Groups, Opportunities and the shopping list alike, so a lower percent can flip a verdict toward buying: that is what one plan, one price basis means.
- **It is a second percent, on top of the Industry page's own percent** (`20261121-093336`), and the two multiply (page 90% × plan 90% = 81% on materials). The page percent scales materials and the product alike, for a whole page. This one is per plan, materials only, and carried to new plans: "I buy minerals under Jita" is not "I value everything under Jita".
- **A price typed on a material row wins and is not scaled.** It is the pilot's own figure. The product's price, blueprint prices and the job fee's adjusted prices are never scaled.
- **New plans start with the last plan's percent**, as they do with the price basis: it describes how the pilot buys, not one plan.
- **Edit setup gains a Pricing section** (price basis, material price %, sale price, spread) under Location & market, which had grown too long. Moving Edit setup into a sectioned side panel is a separate piece of work.
