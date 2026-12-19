# Scope decisions — A Build Group can buy a whole product instead of building it

_Recorded 2026-12-19._

- **The choice is stored on the group** (`boughtPlanIds`), not on the plan. The plan's own page is unaffected, and a plan moved to another group does not carry it. Build Strategy never changes it.
- **A bought product is something on the shopping list.** It adds its purchase price and no materials, job fees, job time or slots. Have nets against it like any other line.
- **Group profit stays sale value minus what is spent**, so a bought product counts its net sale value minus its price.
- **One build/buy per shared material needs no group field.** It will write `buildHere` on every member plan that uses it.
- **The group never stores a `custom` strategy.** Older clients reject it and would drop the whole group.
- **Depth pricing leaves a bought plan's materials out** and prices the bought product at its hub price, not down the order book.
