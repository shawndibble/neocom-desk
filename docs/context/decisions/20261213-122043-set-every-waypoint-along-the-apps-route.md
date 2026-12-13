# Scope decisions — Set every waypoint along the app's route

_Recorded 2026-12-13._

- **Every waypoint sits beside the destination and Stops options, not
  in place of them.** This narrows the "Waypoints are the Stops" and "The
  client plans the path" bullets of 20261003-175151: both still hold for
  the default button. ESI has no endpoint for the client's Shorter or Safer
  setting or its avoid list, so the only way to make the client fly the
  app's route is one waypoint per system. Each is one gate from the last,
  which leaves it nothing to decide.

- **Waypoints only where the client could differ was rejected.** It needs a
  copy of the client's route scoring and three searches per stretch, and an
  in-game avoid list would still deflect it.

- **A single place or a haul is routed from the Character's in-game system,
  by stargate only, under the app's route rules.** Not the hand-picked
  Current System, because the autopilot flies from where the ship is. With
  no route or no location it sets nothing and says why. This needs the
  location scope; Route Safety does not, since its route is already drawn.

- **Add waypoint and the command palette are unchanged.** Adding starts from
  the client's last waypoint, which the app cannot read. The Star Map action
  tile is unchanged too.

- **One call per system is accepted.** A long route is many sequential
  calls in the `ui` rate-limit group; a few hundred fit its window, and a
  refusal stops there and says how many were set.
