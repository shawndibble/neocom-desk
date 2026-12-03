# Scope decisions — Static universe lookups read the bake, then CCP's SDE API, never ESI (issue #6922)

_Recorded 2026-12-03 · issue #6922._

- **No code path calls a static `/universe/*` route ESI retires at compatibility
  date 2026-11-19.** Types, groups, regions, stations, systems, moons, stargates,
  planets, schematics and factions resolve from the baked SDE first
  (`groupNames.json`, `stargates.json`, `planets.json`, factions in
  `npcCorporations.json`), then from CCP's SDE API (`src/sde/sdeApi.ts`,
  `functions/src/sdeApi.ts`). ESI keeps only `ids`, `names`, `structures`,
  `system_jumps` and `system_kills`; `src/esi/registry.test.ts` fails on any
  other `/universe` route. This extends
  `20261015-234032-static-game-data-resolves-locally-first-unknown-skill.md`.

- **SDE API reads pin the dated release `latest` redirects to.** The release is
  resolved once per session (once an hour in Cloud Functions) and records are
  immutable, so each is cached in memory and by the browser's HTTP cache, and
  the callers' esiCache rows keep working offline.

- **The browser sends no User-Agent header to the SDE API.** A browser cannot
  set `User-Agent`, and the API answers the CORS preflight that an
  `X-User-Agent` header triggers with 403. Cloud Functions and scripts send the
  real `User-Agent`.

- **Names the SDE does not carry are built the way the game writes them:**
  "Jita I" for planets, "Jita IV - Moon 4" for moons, "Stargate (Maurasi)" for
  gates (`src/sde/celestialNames.ts`). An NPC station the bake lacks takes its
  system and type from the SDE record and its name from ESI's kept
  `/universe/names`, since the SDE record has no name.

- **Gate kills place kills with the stargate positions in `stargates.json`,
  in kilometres.** `market/gates.json` rounds to 1,000 km, too coarse for the
  300 km gate range.
