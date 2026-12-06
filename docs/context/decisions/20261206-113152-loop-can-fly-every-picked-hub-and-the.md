# Scope decisions — Loop can fly every picked hub, and the Sell now fill does (issue #7136)

_Recorded 2026-12-06 · issue #7136._

- **The planner offers the loop through every picked hub beside the best ISK/jump loop.** `planLoop` also returns the best loop that visits the most hubs with known routes (refined with carry-on as the top orders are) as `alternative`. While the best loop skips hubs, the footer says what flying every hub changes, in words ("100,000 less per jump, 5,000,000 more in total"; never a minus sign, since neither loop loses ISK), with "Fly every hub". It is offered only when that loop makes more in total.
- **Flying every hub is the URL param `route=all`**; "Use the best loop" sets `route=best` and the footer then shows what the best loop changes. The Panel's meta says "Best order through every hub".
- **Ticking "Fill the rest with Sell now items" also flies every hub**, one press: the Sell now items that pay are mostly on the legs to the hubs the slot-limited loop skips, so a fill that kept the short loop added little and only showed a reason. Unticking it goes back to the best loop.
- **Edits keep their route.** While edits keep the route, no other route is offered, and ticking the Sell now fill leaves the route as it is; switching route drops the edits.
- **`route=all` stands on its own.** Switching to Sell now mode keeps it; "Use the best loop" goes back.
