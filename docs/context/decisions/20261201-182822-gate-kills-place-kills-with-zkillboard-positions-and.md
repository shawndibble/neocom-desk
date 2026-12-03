# Scope decisions — Gate kills place kills with zKillboard positions and ESI stargates

_Recorded 2026-12-01._

- **A kill's position comes from zKillboard's own answer, not an ESI killmail call.**
  zKillboard's `pastSeconds` reads return the full ESI killmail, `victim.position`
  included (every kill in a December 2026 sample had it), so a second call per kill
  would return the same figure. A kill without a position is not placed at any gate.
- **Gate positions come from ESI `/universe/stargates/{id}/`, not `market/gates.json`.**
  `gates.json` is the same in-system frame in metres but rounds each axis to the
  nearest 1,000 km (up to about 866 km off), wider than the 300 km Gate kills
  distance: a kill 5 km from the Arnstur gate in Todifrauan reads as about 500 km
  from its baked position. The gates to read are the stargates zKillboard names as
  each kill's nearest place; a kill whose nearest place is something else is not
  counted, even if a gate is within 300 km. Each stargate is read once and kept in
  memory.
- **A system whose kills or stargates could not be read shows Gate kills as unknown,
  never as none.**
