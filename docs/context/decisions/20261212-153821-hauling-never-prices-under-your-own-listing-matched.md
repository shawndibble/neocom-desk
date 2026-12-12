# Scope decisions — Hauling never prices under your own listing, matched by price level (issue #7423)

_Recorded 2026-12-12 · issue #7423._

The **Expected Sell Price** never goes one tick under a sell order any of your Characters has at the destination station. Destination books are anonymous, so your orders are recognised by price level: a level holds someone else only when it has more orders than you have there (orders, not units, so a partial fill since the book was read does not count as a rival).

The units listed within reach, **Days to Sell**, the demand cap and row selection are those of the unmarked estimate. What follows from the price (profit, pay-at-most and the supply depth worth buying) uses the new one, so a supply-limited quantity can rise by the levels the higher price makes profitable. Known limit: a book read before you repriced still shows your old price as a rival's.
