# Scope decisions — Courier filters by From and To system, with Pickup Range counted from the From system

_Recorded 2026-12-12._

- **The From system anchors the pickup, it does not match it.** It defaults to the Current System, and the Pickup Range counts jumps from it, that system included. Any distance keeps every haul. Picking a From system never changes the Current System.
- **To system is any system, and the Delivery Range counts from it.** It defaults to This system only and offers no Any distance, which would leave a picked To system filtering nothing. Until the jump distances are known, the exact match applies.
- **Both ranges are the app's Distance presets.** A saved or linked typed number snaps up to the next preset, so no haul seen before disappears; over 20 becomes Any distance.
- **The region pickers are gone, the region filter is not.** A Reverse Lane is still paired region to region, so following it sets the two region filters, shown as removable pills, and drops From system, Pickup Range, To system and Delivery Range.
