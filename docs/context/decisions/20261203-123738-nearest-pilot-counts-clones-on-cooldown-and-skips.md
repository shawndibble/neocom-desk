# Scope decisions — Nearest pilot counts clones on cooldown and skips unplaced structure clones (issue #6918)

_Recorded 2026-12-03 · issue #6918._

- **A jump clone on cooldown still competes for Nearest pilot, and the line says when its clone jump is ready.** The brief both says a clone "only counts if its owner's clone jump is available" and mocks "ready in 6h"; a 6-hour wait often still beats a 20-jump flight, and the player decides, so the line shows the wait instead of hiding the clone. A pilot already in space wins a tie with a clone, then the clone ready soonest.
- **A clone in a structure the structure cache cannot place is skipped silently.** The panel reads only cached data and never fetches clones, assets or structures, so an unresolved structure has no system to count from; noting it on the line would add text about a clone the player cannot be routed to.
