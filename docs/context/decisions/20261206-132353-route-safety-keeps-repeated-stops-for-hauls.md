# Scope decisions — Route Safety keeps repeated stops for hauls

_Recorded 2026-12-06._

Replaces the "a system is a stop once" rule in
`20261003-173108-route-safety-plans-several-stops.md` (its "The link keeps the
typed order" bullet). The rest of that decision stands.

- **A link may name a system again once another stop comes between.** A Move
  haul flies Mastakomon → Jita → Poinen → Jita → Uuhulanen → Jita: every return
  to the destination is a real leg with its own route and risk. Keeping the
  first visit only dropped those legs. A stop in the system just visited is
  still dropped (it adds a zero-jump leg), and the picker still refuses a
  system already listed, so a hand-typed trip is unchanged. Each row is its own
  row to drag, move or remove.

- **A trip with a repeated system can't be optimized.** The optimizer would
  fly both visits back to back at no cost, which is no longer the trip. The
  switch is off with a one-line reason, as for an unreachable stop. The start
  counts: a stop in the start system blocks it too.

- **The ten-stop cap still holds, and the Move page says when it bites.** A
  haul's returns now count as stops, so a long haul's link can name more than
  ten. Route Safety keeps the first ten; the Move page says so in one line
  beside the link rather than cutting the link at a trip boundary.

- **"Set waypoints" on the Move page sets one trip.** The EVE client drops a
  waypoint already in its route, so sending every leg skips the later returns.
  The section button sets the stops up to and including the next delivery,
  and says "for This Trip" when trips follow; once that trip's legs are ticked
  it sets the next.

- **Route Safety's "Set waypoints" sets a repeating trip in parts.** Each part
  ends just before a system already in it, so the client keeps every waypoint.
  The button says "part 1 of 2", and the note names the system to press again
  at. After the last part it starts again at part 1; a changed trip resets it.
  A trip with no repeat is one part, unchanged. No new control: the same
  button sets the next part.
