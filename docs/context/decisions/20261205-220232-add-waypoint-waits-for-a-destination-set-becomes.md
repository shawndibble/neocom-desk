# Scope decisions — Add waypoint waits for a destination; Set becomes Replace destination

_Recorded 2026-12-05._

- **"Add waypoint in game" is hidden until the character has a destination, and "Set waypoint in game" then reads "Replace destination in game".** This amends the 2026-10-31 Assets row menus decision, which offered Add after Set unconditionally. Right-clicking a station showed two near-identical waypoint items, and Add means nothing without a route to extend.
- **"Has a destination" is the app's own record, not the game's.** ESI has no endpoint that reads the autopilot route, so `src/stores/waypointDestination.ts` marks a character after any successful waypoint write (every caller goes through `setWaypointsInGame`). It lives in memory for the session: after a reload, or after the pilot reaches the destination in game, it is wrong until the next Set, and the menu falls back to Set only (reload) or keeps offering Add (arrival).
