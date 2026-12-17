# Scope decisions — Event LP stores: where to find their stations (issue #7548)

_Recorded 2026-12-17 · issue #7548._

- **Store hosts are a curated list, `src/features/loyalty/lpStoreHosts.json`.** ESI and the SDE don't say that an event store (Nexus FreeNet) is a tab in other corporations' stations. One row per event store; the bake (`lpCorpStationSystems`) and the app read the same file, so the LP Store landing's Nearest and the store page's nearest-station line agree.
- **Nexus FreeNet's hosts are DED and the four empire navies only.** That is what CCP's Winter Nexus 2026 news says. Ammatar Fleet and Royal Khanid Navy are left out until someone sees the tab there in game.
- **The store page's line, not Find nearest.** The nearest-station line already links the station and its route; a Find nearest kind for one event store would be a picker entry most of the year. Every caller of `nearestNpcStation` (standings, BPC sourcing) now counts host stations too.
- **The landing's Nearest needs the Cloud Function redeployed.** It reads `functions/src/data/lpCorpStationSystems.ts`, regenerated here from the baked stations; functions are not auto-deployed.
