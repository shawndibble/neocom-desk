# Scope decisions — Loop fills what the order slots leave with Sell now items

_Recorded 2026-12-06._

- **An opt-in Sell now top-up, Loop only for now.** In Sell order mode, when the free order slots are the limit (or the top-up is already on), the Loop footer shows "Fill the rest with Sell now items". On, each leg is planned as before with sell orders first; then a second `planTrip` pass fills the hold space and budget left with Sell now items (sold to the destination's buy orders, so they take no order slot). An item already bought on that leg as a sell order is never bought again as Sell now. The state is the URL param `fill=now`.
- **A checkbox, not a button.** The top-up is a state that stays on (and is kept in the URL), not a one-off action, so §6c's cue for it is a checkbox. It stays visible while on, even when a filled leg's limit becomes the hold or the budget and the slots note goes.
- **Sell now buy orders are scanned only when the top-up is on**, as a second keyed load that starts once the list scans are in, so turning it on never blanks the current plan; the control says "Scanning buy orders…" until they arrive, or that they failed, with Try again. Sell orders and Sell now share no demand: their sold counts are kept apart.
- **Sell now lines are tagged "Sell now"** in the leg tables while the top-up is on, so the pilot knows which to post and which to dump. They stay in Copy multisell: pasting at the buy order's price fills at once.
- **One way is not covered yet.** Its table edits list rows only; mixing Sell now rows into it is its own change.
