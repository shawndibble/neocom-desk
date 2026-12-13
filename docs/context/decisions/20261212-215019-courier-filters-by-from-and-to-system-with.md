# Scope decisions — Courier filters by From and To system, with Pickup Range counted from the From system

_Recorded 2026-12-12._

- **The From system anchors the pickup, it does not match it.** It defaults to the Current System, and the Pickup Range counts jumps from it, that system included. A blank range keeps every haul. Picking a From system never changes the Current System.
- **To system is an exact match** on the drop-off system.
- **The region pickers are gone, the region filter is not.** A Reverse Lane is still paired region to region, so following it sets the two region filters, shown as removable pills, and drops From system, To system and Pickup Range.
