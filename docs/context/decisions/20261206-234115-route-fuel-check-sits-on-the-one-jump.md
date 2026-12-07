# Scope decisions — Route fuel check sits on the one jump leg, no multibuy copy (issue #7193)

_Recorded 2026-12-06 · issue #7193._

- **The fuel check goes where the fuel is counted once.** The owner (2026-12-06), reviewing PR #7200: the trip line and the leg's Jump drive card both said "31,250" fuel when only one leg jumps. When leg 1 is the only leg that uses the jump drive, the named check (isotope, all on hand / N short, tooltip) replaces the plain "N isotopes" on leg 1's in-use Jump drive card, and the trip line drops its Fuel item. Otherwise it stays on the trip line: a later leg starts collapsed, so the check would hide there, and with two or more jump legs the trip line is a real total. A single-leg trip gets the check on its card. On hand always means the trip's start system.
- **No Copy as multibuy for the shortfall.** The owner (2026-12-06): it copies one item, so typing the number in game is nearly as fast. This drops item 4's copy action from #7193; the shortfall is still shown.
