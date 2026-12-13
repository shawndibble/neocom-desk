# Scope decisions — Courier filters by From and To system, with Pickup Range counted from the From system

_Recorded 2026-12-12._

- **The From system anchors the pickup, it does not match it.** It defaults to the Current System, and the Pickup Range counts jumps from it, that system included. A blank range keeps every haul. Picking a From system never changes the Current System.
- **To system is any system, and the Delivery Range counts from it.** Blank matches that system exactly; a number keeps drop-offs within that many jumps of it. It differs from the Pickup Range, where blank is no limit, because From system has a default and To system does not. Until the jump distances are known, the exact match applies.
- **The region pickers are gone, the region filter is not.** A Reverse Lane is still paired region to region, so following it sets the two region filters, shown as removable pills, and drops From system, Pickup Range, To system and Delivery Range.
