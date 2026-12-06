# Scope decisions — Place Info solar system view reads live activity, zKillboard and neighbours

_Recorded 2026-12-06._

- **Place Info's solar system view reads live data.** It shows last-hour ships, pods, jumps and NPC kills from the ESI activity feeds (the same read as the Star Map panel), the last 24 hours of ship and pod kills, an hourly ship-kill bar chart and the five latest ship losses from zKillboard, stations with their services, Yours here, planets, the manufacturing and reaction cost index, and the neighbouring systems with their last-hour kills. This supersedes the "baked data only, no neighbours" line of `20261202-193936-place-info-shows-solar-systems-the-star-map.md`.
- **Jumps and NPC kills are last hour only.** ESI publishes no history for them and zKillboard does not carry them, so there is no 24-hour figure and no hourly chart for either. Ship and pod counts for 24 hours come from zKillboard and are labelled as its figure; the last-hour tile stays ESI's so it matches the map.
- **A zKillboard system read asks for one page.** A system with a full page of kills shows the 24-hour count with a plus sign, because the true count may be higher.
- **A zKillboard failure blanks only its own figures.** The ESI tiles, stations, neighbours and the rest still show; the 24-hour sub-figures and the bars say zKillboard is unavailable, never zero.
- **No danger percentage and no "busier than" ranking.** There is no source for either in the app, so neither is shown. Colour is Kill heat on the ship-kill figure, with the number always printed.
- **No research cost index.** The cost-index feed the app reads is manufacturing and reaction only.
- **Station services are a filter, not a pill on every row.** Chips with match counts narrow the station list (all picked services must match), rows show the name without the system's own name, and a system with more than six stations shows six until Show all. A station's full service list stays in its own Place Info.
- **Show on map and Avoid sit beside Set destination (revised).** Shawn's mockup carried both and asked for no section to be missing. Avoid shares `useAvoidSystem` with the Star Map panel, so the two surfaces cannot disagree.
- **A zKillboard read is a single page of 200.** Kills past it are missing, the 24-hour figures read with a plus sign and the bars say the oldest hours may be missing. A page that loses entries to parsing can read as short without the plus; accepted.

## Follow-up: Danger and activity pattern

The Danger tiles (kills and pilots in 7 days, solo share, average gang) and the "When it's
active" charts (ships destroyed by hour of day and per month) read zKillboard's
`/api/stats/solarSystemID/<id>/`, parsed in `parseSystemStats`. The earlier "no danger %" decision
stands: no percentage is invented, every figure is one zKillboard reports. Still not shown: jumps
per hour or NPC kills over 24 hours (ESI publishes the last hour only) and a Research cost index
(the cost-index feed carries manufacturing and reaction only).

## Follow-up: known structures

Stations come from the static game data, so they are NPC stations only. A separate "Known structures" list shows the player structures the app has already resolved (`listCachedStructurePlaces`: assets, orders, saved places) in that system. ESI has no public list of structures per system, so the list is never claimed complete and carries a note saying so. The service filter chips stay on NPC stations, the only ones with service data.
