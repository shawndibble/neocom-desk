# Scope decisions — Order Detail copies the row's Do this price

_Recorded 2026-12-09._

- **The Order Detail Copy button copies the price the row's "Do this" names (`doThisPrice(rowFixCall(row).call)`), including a station undercut with no Order Floor.** The row's cell and its right-click "Copy new price" already offered the one-tick undercut without a floor (20261017-091750), so the modal showing no Copy button for the same order was the odd one out. This supersedes 20260924-013535's "with no Order Floor ... carries a price with no copy affordance" for the modal: the undercut is still an instruction without a cost basis, only its profit cannot be judged. The cheapest rival itself stays a fact with no copy.
- **While walking the work-through, the click-time book price wins over the row's price**, except for "raise price", which comes from the Order Floor the book knows nothing about. The row's undercut was read when the page loaded; the walk reads the book again, so a rival who moved or left is not copied. "No rival" in the walk means no Copy button.
