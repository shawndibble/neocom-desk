# Scope decisions — Loop's buy lists are editable and an edit keeps the route (issue #7136)

_Recorded 2026-12-06 · issue #7136._

- **Each leg's Buy list is editable as One way's is**: a tick per line, a Bring input, and Select all above the list. Unticked lines stay in the list, dimmed, so they can be ticked again. Bring 0 unticks. The meta line counts "N of M in the trip".
- **The first edit keeps the route.** The loop stops searching hub orders and keeps the path (and its skipped hubs) it showed when the edit was made. Later legs still re-plan around the edit: a raised Bring carries on and takes hold space from them; an unticked line frees it. "Re-plan the loop" in the footer drops every edit and searches again.
- **Only lines the planner bought can be edited.** Items it passed over can't be added on a Loop leg; One way does that.
- **Edits are kept per leg and per kind** (`LegEdits`: sell order lines and Sell now lines apart), so a Sell now edit never moves the same item's sell order line. An unticked sell order item is never bought as Sell now on that leg. An edited line stays a candidate even when carried cargo fills the hold, so it never vanishes from its leg.
- **Refresh keeps the edits; a new scan key drops them** (other hubs, category, mode, Character or max price), as One way's edits do.
