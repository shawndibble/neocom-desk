# Scope decisions — Place Info solar system view reads live activity, zKillboard and neighbours

_Recorded 2026-12-06._

- **Place Info's solar system view reads live data.** It shows last-hour ships, pods, jumps and NPC kills from the ESI activity feeds (the same read as the Star Map panel), the last 24 hours of ship and pod kills, an hourly ship-kill bar chart and the five latest ship losses from zKillboard, stations with their services, Yours here, planets, the manufacturing and reaction cost index, and the neighbouring systems with their last-hour kills. This supersedes the "baked data only, no neighbours" line of `20261202-193936-place-info-shows-solar-systems-the-star-map.md`.
- **Jumps and NPC kills are last hour only.** ESI publishes no history for them and zKillboard does not carry them, so there is no 24-hour figure and no hourly chart for either. Ship and pod counts for 24 hours come from zKillboard and are labelled as its figure; the last-hour tile stays ESI's so it matches the map.
- **A zKillboard system read asks for one page.** A system with a full page of kills shows the 24-hour count with a plus sign, because the true count may be higher.
- **A zKillboard failure blanks only its own figures.** The ESI tiles, stations, neighbours and the rest still show; the 24-hour sub-figures and the bars say zKillboard is unavailable, never zero.
- **No danger percentage and no "busier than" ranking.** There is no source for either in the app, so neither is shown. Colour is Kill heat on the ship-kill figure, with the number always printed.
- **No research cost index.** The cost-index feed the app reads is manufacturing and reaction only.
