# Survey ledger

What `/add-missing-features` knows about the third-party EVE tool ecosystem and
Neocom Desk's own coverage. A **reference for the next run**, not a run log:
updated in place, never appended to. Read it in step 1, curate it in step 7,
keep it near ~150 lines. Delete run metadata on sight. When a section grows,
compress it (names over narrative, the reason over the story) instead of adding.

## Tools surveyed

Gap-analysed at least once; dedup before spending a slot. `(#n)` = ticket it
surfaced.

**Live, pipeline-relevant (all covered unless a ticket is named):**
EVE Blue Desk (evebluedesk.com; blueprint contract-price estimator by runs/ME/TE with confidence, stability and sell-through bars, Deals tab, pins, bulk paste estimator, screen scanner; thread posts 1-16 + screenshots read; #6358; its history-based figures are killed 30), eve-exchange.com (#5002), Eve-Omnitool (#5134), EVE Motor Market / MoMa
(#3985–#3995; 1.1.2–1.1.6 read: #6386–#6388), EVE Ledger (#3908–#3910), EVE Farm (#5127, #5128), EVE Console
(#4530, #5974, #6429; every release v0.9.7–0.9.19 read), EVE Market Tool, ForgeWire (#4550), JitaSpace, EVE-NAV, Missioneers'
Atlas (LP finder = #718/#1050/#1068), IndustrialEVE (PI alerts: kill-tests 12,
17, #956), EWT PI Tools ("User Planets" = Advisor worklist), Pod Warden (ADR
0020; 1.0.2 read, #6912), EVE Nexus (mobile; EVE Empire/Pod-shaped, cleared item by item),
Adam4EVE, Ravworks/Slipway (Jobs view = Active Jobs), EVE Tycoon, Janice
(#4022), EVE Appraisal, Iron Whales Appraiser, Fuzzwork, EVE Ref, EveLens
(#5006), jEveAssets (releases to 8.2.3 + GitHub issues/PRs to #597 read; #6165, #6166), GESI, Dr.MoonGoo, EVE Horizon, EVE Forge,
EVE-HUB, RIFT (desktop; wallet Insights, asset filters, What's new list v2.2–6.2 read in full; #5601, #5602, #5605), EVE Industry Scanner Tool (#5007), Blizbor's skill trio (#2390; no
licence, data unusable), Quantum Anomaly (#1040), Uedama Scout (#1043), EQM
(2.0–2.5.1 changelog + Local Scan/D-Scan docs read; repo n00bgames/eve-quartermaster, v1.0–1.0.7 industry/PI/PLEX/HyperNet notes re-read, post 51 is a UI-overhaul teaser; #5668, #5669), EVE Retroindustry (v0.11.27–41 release notes and the whole README/site inventory read; nothing newer than 0.11.41; #5797 rejected), Canopus (v1.0–1.6.3; 1.3+ is combat sim, outbid price = #1421, injectors per plan = `skillInjectors.ts`: PI calculator, LP store pricing, My trades, Doctrines multibuy, freelance board = all covered or killed), EVE Industry Scanner Tool (v0.7–1.1.8 read; #5853's sibling items all covered), 404 Flight Deck (forum thread 523037, v5.0.0 early access, browser + Stream Deck profile builder; thread read in full: ME research ISK in build profit = `.out-of-scope/blueprint-job-planning.md`; Jita saturation/30-day dump = `tradedPriceCheck`, vs 90d; refine implants = `20260922-173854`; crystal wear = `chargeChoice.ts`; haul-vs-sell cargo = `hubHaulGaps`, kill-tests 16/47; D-Scan fight-or-flight and Stream Deck = kill-test 2/non-ISK; corp buyback = 1; #none), Vyraj (madalinmiclea/vyraj, all-in-one web PWA; README + `src/data/changelog.ts` to 2026-11-10 read, Romanian strings in `src/i18n/en.ts`; PolyForm Strict, ideas only; #6199, #6200), EVE: Ore to ISK (RJPugsley/Ore-to-Isk, native macOS, MIT, v1.0 beta 2026-11-16; forum post + README + all 37 `Resources/Help/*.md` read; #6284). EVE SMARTS (evesmarts.com, v1.0, live; one player's server collector snapshots every order every 15 min and infers fills/re-prices/cancels; all 40 reports read from the in-app catalog in a normal browser, ToS bars scripted querying; #6886–#6889).

**Examined, nothing left:** EVE Tool (evetool.app, Windows v0.7.8: flip finder = 1/3/10, gank watch = #5643, WH map = 2), Capsuleer One (macOS Swift; haul calculator = 1/3/10), Ore Field Depletion Tracker (= Survey), Ore calculator reprocess-or-sell (eve.morningbrief.link, down; = `oreDecision`), evetrade.ru, EVE Contract Bot (= Contract notification events), The Bounty Bid (cross-player), SolCore Dynamics, EvE Blueprint, EVE
Courier, ISK.GG, EVE Miner Hub, EVE-Industry-Scanner,
EVE TradeLooper, EVE Night Trade Tools, SquadB Excel workbooks (EVE Online
Excel Workbook v1.6, EVE Market Analysis v1.1; CCP's Excel add-in), TradeRelay, EVEAIO, MONW, Mudoteve,
Solo Industry App, ArmedATLAS V2, PlanetFlow.APP, Cradle of War, EVE Balance,
EVE Data Site, PIM, EVE PI Manager, Web-based PI Tracker, JitaStocks, Indeve,
EVE Fleet Mining & Ratting Tool, FW LP Store cart tool, EVE ONE, EVE Buddy,
CLI Metenox Calculator, Eden Buyback, Lazy Blacksmith, EVE Orchestra,
Alysii's PI Scheme, EVE Planetary Planner, Upwell Fuel Monitor, ETM v2,
AllianceAuth Market Manager, EVE Tycoon MCP server, EVE Metro, EVE Omni (4.0.74–5.5.1 changelog re-read: wallet analysis, T2 planner, Upwell hold, gank systems, trade guards all built),
Eve Deep Industry, SNOW//OPS, New Eden Command, eve-hub.ru,
eve-gatecheck.space (basic checker = Route Safety; premium waypoints/ship types/finder/war intel read; #5929), Telescope, EVE HUD (danisxlab/eve-hud, GPL-3 Electron second-screen dashboard; thin views of covered data, log-reading extras: kill-test 2), EveSynapse (evesynapse.app, Go all-in-one, 23 modules, repo natemsz/evesynapse, ideas only; own server-side hub sweeps so market-wide features die on 1 and 14; CHANGELOG + releases to v1.0.7.1 + wiki read; #6431, #6432; roadmap PI simulator, moon tax, mining dashboard, item compare unassigned), EVE Killmap, The Bounty Bid, PI Nexus, sde-deltas, Gatewatch, EVE
PvP Corp Activity Search, EVE Threat Checker (eve-threat-checker.netlify.app, logged-out zKill+EveWho PvP threat scorer; every screen is Pilot Lookup's local-list threat read or a leftover below), Forge Ledger, New Eden Trade, Keystar, AstraCore,
OMIP (Wilm0rien/omip, Go desktop corp-director aggregator, last push 2024-04, README read in full; every pipeline screen is built, see leftovers), evehelper.pages.dev, eve-webtools PI, LedgerParser, IntelParser and Fitlab (roadmap.json and changelog.json per app; every item shipped here or killed: mining history = 90-day overview, PI alerts/forecast/ISK-hr = Advisor, Local threat/Pilot lookup, fit cost + Improve). EVE Crews (lore roleplay layer, no
market endpoint) and Isktracker Incursions (non-pipeline) are out of remit.
Weak gaps noted, never filed: J-space class/effect/statics in Place Info
(Anoik.is, ellatha.com); a downtime-vs-ESI-outage stale-data line
(eve-offline.net).

**Unconfirmed lead:** New Eden Trade says it reads CCP's "Safety Tax" from the
wallet journal. Nothing in our code models it; verify the ESI journal ref type
before pitching.

**Moon-tax plugins (fully covered, no candidates):** aa-miningtaxes (Alliance Auth, live; per-rarity rates #4069, CSV export #4946, running account and reminders #6294, wallet payment matching; monthly interest rejected in `20261018-134402`; top-miners leaderboard = re-sort of miner totals, system/security filters moot for an observer-based book).

**Dead or unreachable:** SeAT Mining Taxes (Pathel/mergederg `seat-mining-taxes`, last push 2018, never usable: ore-tier rates, per-player invoices across alts, wallet-journal paid detection; all built as Moon Mining Tax / Corp Tax Book, #523, #4055, #6308, `paymentLinks`), Evernus (archived 2019), EVE Panel, EVE GURU / Production Ledger,
EveTerminal.io, Mining Timer Tool, EVE Hauling Advisor, EVE Market Pro (HTTP
530), scan.eveonline.it (503). Reddit returns 403.

**Route planning (#6282):** DOTLAN route + jump planner, ARGUS (eve-argus.app;
camp-aware routing, capital planner, blue landings), EVE Courier, EVE-NAV,
HookWatch (skyhook multi-stop), MISMAPS, Eve-Scout API, Wayfinder (Pathfinder
successor), PushX quote; Red Frog calculator 404. None shows a trip time.
Cat's Eye (CatsEye-EVE/CatsEye, web + Windows map, no login, v1.6.x Dec 2026;
README (2.7.0 Market section) and forum thread 523083 read; #6878–#6880).
References for route work: CCP's Route Calculation guide (costs =
`jumpRoute.ts`), Map Data guide (1 LY = 9.46e15 m; jump drives low/null only),
ESI `POST /route` (`avoid_systems` and one-way `connections` each ≤1000,
uncached, group `routes` 3600/15m, no region avoid), SDE JSONL map files
(`mapStargates.position` = in-system gate metres; `position2D`;
`mapSecondarySuns`/`systemWideEffects` 2026; sov is ESI-only). Our map bake
reads Fuzzwork's CSVs (`mapSolarSystems`, `mapSolarSystemJumps`,
`mapDenormalize` — gate positions are group 10), not CCP's JSONL; moving to
CCP-direct is plumbing, not a candidate.

**Remit (#2328, decision `20260929-234357`):** intel and travel tools are in
scope: route safety, Thera/Turnur connections, pilot lookup. "Intel" alone no
longer clears a tool. Client-reading intel (Local scan, DScan) still dies on
kill-test 2.

**Three classes are closed**; a sweep's job is to notice a tool fitting none:

1. _Web industry planners_ (kill-test 6): eveindustry.app, EVE Cookbook,
   EveIndy, eveindustryplanner.com, eve-industry.org, eveonline-industry.com,
   EVE OS Industry, calculator.city, Eve Nexus, dev-eve.lothriell.com,
   angrytiki/eve-industry-tracker.
2. _Bulk appraisal_ (Appraisal does it and more): Goonpraisal, Fuzzwork
   Evaluator, EVE Workbench, dd24tool.de.
3. _Market/trading discovery_ (kill-tests 10, 1, 3): theoz.space, Adam4EVE
   margin finder, evetools.dev, evetrade.space, Oracle Market Genius, Trading
   Matrix, EveBoosters.com, ETT. All-in-one companion apps are the same set,
   their extras dropping on remit: EVE Online Tooling, EVE Tools Suite, Koru
   Desktop, EveTogether, ECT EVE Assets (v3.0.1 read: resizable columns = #5866; no column reorder/picker), Pod, EVE Empire (changelog 1.4–2.2.0 read, raw at `/notes/whats_new_en.md`; overlay is non-ISK
   read in full, PI planner screenshots; #5642–#5646), Esparto Industries,
   Capsuleers.app/eHub, ISKONOMY, Vigilant, EVE Flipper.

**The only open axis is eventing/actuation, not calculation.** EVE Market
Order Assistant (hotkeys the next reprice; kill-test 2, contested TOS) and EVE
Contract Bot (dead; prior art for #1091) are the only examples.

**Survey method:**

- **GitHub is swept** (520 repos, 58 queries): ~40% planners, ~25% screeners,
  ~15% ESI libraries, ~15% killboard/intel, a dead tail. Re-sweep only on
  **new-expansion vocabulary**, within ~6 months of a release (query the
  expansion's mechanic nouns). The web-search leg is worthless.
- **Forum category JSON** paginates (`more_topics_url`): fetch pages 0 **and**
  1 minimum, sort by `last_posted_at` (a bumped thread can carry a new feature).
  Individual tool threads (`/t/<id>.json`, NOT `print=true`, which rate-limits after a few calls) list every update post.
- **Services category (id 61) is swept and spent**: buyback, freight and
  wormhole real estate are cross-player commerce (kill-test 1). Do **not**
  build a directory of third-party rate cards; they go stale and the app lies.
- **A title is a weak classifier.** Unexamined, not cleared: Wayfinder, Atlas, MISMAPS, WHMapper, Socketkill, PEARL, Eve PvP Radar, EVE
  Fit Assistant, EVE Link, EveHunter, Eveswitcher, Insurgency Tools, Project
  Eden, Eve Ship Stats. Cleared as non-ISK before #2328 (re-check route
  safety, Thera or pilot lookup): Rangefinder, Nexum, Helm, EVE411, W-Space
  Atlas. Cleared on kill-test 1, not domain: ADAPT, OpsCore v2, EasyEve.
- **CapsuleerKit (capsuleerkit.com)** is a directory and is spent.
- **Abyssal tools** (focus sweep; #5800-#5802): MutaMarket (contract browser,
  estimate beside ask, odds/cost calculator, collections, API), Abyss Tracker /
  EVE Workbench (run logs, loot, weather stats), Pyfa (mutation sliders; #2008
  module management declined, #2617 contract-search button open), Beulea's EVE
  Contracts, Iron Whales Appraiser, Abyssal Tactician, ISKonomy. None ranks
  owned rolls by fit effect or has a mutation-aware optimizer.

## Already covered — don't re-propose

**A closed issue is not proof**; a number alone can be an owner rejection. Grep
the module or route, in `GLOSSARY.md` vocabulary, on `origin/develop`.

- **Market**: undercut detection, order competition/health, full order book,
  hub gap (`hubHaulGaps`), variation/meta compare, Open Orders (sell-through,
  multi-char, outbid suggested price, work-through), Quickbar price alerts,
  Sold/day (`dailySales`), public structure markets (opt-in `structureMarkets`
  scope, decision `20260906-203425`).
- **Appraisal**: single/multi-hub, refine-then-sell off the character's REAL
  skills (facility rate assumed), contract-line value, shareable pile, saved
  shopping lists minus owned with hold-fit (#2868, #2931), Copy sell list.
- **Industry**: realized profit, build-vs-buy, Build Groups/Opportunities and
  Market-Wide (ranking covers Ravworks and Omnitool "What to build"), "All
  owned" blueprint library (#2335), Order Depth, job slots, owned stock/Craft
  Sweep, Active Jobs, Production Log chart, price history + 7-day SMA, reactions
  as an `activity`, blueprint material calc, `oreDecision` (owned ore).
- **PI**: stop-tier recommendation, fed/starved pins, reset-run batching,
  measured extraction rate, cross-colony coordination (ADR 0012), richness
  estimate + fitted plan, Advisor worklist (#954/#960) with ISK/hr (#956),
  restart cadence (#959), time-to-full (#958); `pi/chain.ts`, `factoryBalance.ts`.
- **Wallet/LP/Assets**: balance chart, corp divisions, ISK/LP nets cost and
  `required_items`, portfolio value. **Mining**: ISK/m³ survey (#3222, #2160),
  moon-ore ledger tax (renter-side), ore/ice yield. **Stock**: `/market/stock`
  (Stock Targets; #643 was rejected first). **Corp Ops Board**: fuel clock.
- **Contracts/Courier**: item-exchange/auction value; ISK/jump, ISK/m³,
  Reverse Lane, Endpoint Space, Completion Risk, Going Rate bait detection.
- **Travel**: Hauling Trip Plan (`haulPlan.ts`, multi-stop), waypoints, route
  safety, Thera/Turnur, Ansiblex legs, multi-stop order (`tripPlan.ts`),
  jump-drive legs/fuel/fatigue, hull mass, pod-kill/EDENCOM avoid, gate kills.
- **Skills**: plan import (Append/Replace dedupes), EVEMon/EFT/queue import,
  remap optimizer, masteries with "Add tier to plan", Skill Detail unlocks
  (#400), Skill Compare, Alpha caps.

- **Abyssal** (all shipped; don't re-pitch): mutation editor with roll quality
  and "Load rolls from my assets" (`FittingMutationPanel`, `MutationFromAssets`),
  Variations, weather in every stat (`abyssalWeather.ts`), run planner
  (`abyssalRun.ts`), Share Code v3 rolls, MutaMarket estimates in Assets, Item
  Detail and contract price check (`features/abyssal/`). Fit appraisal cannot
  price a mutated module: a Fitting stores rolls, not the item id.

**The "engine computes it, the UI never shows it" scan is SPENT.** The
productive inverse is a surface drawing a conclusion the engine could sharpen.

## Standing kill-tests

Numbering is stable; later runs cite these by number. Append, never renumber.

1. **Cross-player wall.** No cross-player ESI; kills arbitrage, buybacks.
2. **No write-scoped ESI** (`esi/registry.ts`); kills relist, automation.
3. **Picture of data already on screen.** Killed: depth chart x2, Gantt.
4. **One caller ≠ covered**; the finding is a surface acting WRONG (#824).
5. **No historical ESI series**; kills cost-index-over-time.
6. **Settled scope wins**: `docs/context/decisions/`, `.out-of-scope/`.
7. **Assets endpoint has no timestamp**; kills staleness/idle-inventory.
8. **Not in `pollDomains/` ≠ sampled.** Assets is page-visit-only.
9. **A scope wired for one feature isn't free for another** (`structureMarkets`).
10. **Materials are fungible**; kills FIFO cost reconstruction either side.
11. **`walletJournalFilter.ts` exists**; a ref_type view is only a saved filter.
12. **A module header comment can be a settled decision** if it ARGUES a boundary.
13. **A pre-investment calc with no ESI ground truth is a maintenance trap.**
14. **No bulk market-history endpoint**; kills market-wide movers/trending.
15. **Every real route requires a Character** (`FEATURE_ROUTES`, `ScopeGate`);
    a logged-out-only tool dies here, a travel/intel tool behind sign-in is on remit.
16. **`invTypes.volume` is assembled, not packaged**; narrows product volume.
17. **A PI pin's live state is untrustworthy or deliberately unread.**
18. **A badge is noise when most rows pass**; mark exceptions only (#1015).
19. **Shipped copy can promise what doesn't exist**; grep `en.json` (#1020).
20. **A baked SDE field that looks like the answer usually is not** (the claim
    this skill gets wrong most). `stations.json` `typeId` is not capability;
    `staStations.operationID` is, unread by `build-sde.mjs` (#1040).
21. **A shipped premise makes a decision stale**; prove it moved (#942/#1040).
22. **A prohibition's REASON is narrower than its title** (#946, #1043).
23. **Check what the ADJACENT cell is computed from**; unify sources (#1043).
24. **A decision can scope ITSELF** (mirror of 22); read the LAST bullets.
25. **Bound error against the DECISION MARGIN, not the total** (#1048).
26. **A counterfactual must be an action available AT THAT VENUE.**
27. **Fees are a fault line**; check every ISK figure. Right in `buildVsBuy`,
    `ownedStockSale`, `orderExits`; absent in `makeOrBuy`; wrong in #1050/#1051.
28. **A stale code comment can send a run down a dead end**; check the fact.
29. **Before "the SDE has no mapping", search `market/attributes.json`** (#1058).
30. **Contract-snapshot "sold" history is measurable but not worth a pipeline** (Blue Desk's core: sold counts, sell-through, trend). Measured 2026-11-17 on EVE Ref snapshots: the ARCHIVE carries `date_issued` and `issuer_id` (our snapshot rows drop them) and history is public every 30 min back to 2019, so no accumulation wait. Of single-copy listings, 8% leave before expiry in 24h; relists by the same issuer explain only 2-13%; cheap listings leave ~3x as often as dear ones (15% under 0.8x peer median vs 4-7%), from ~150 distinct issuers, so leaving tracks buying. Still killed on review: a 5-7% noise floor of cancels and scrape misses, "cleared at" biased low (leavers skew underpriced) and high (fast sales fall between snapshots), right-censored days-listed, too few events per blueprint, a niche audience, and sold vs cancelled is unseparable. "Listed N days" is dead: 91% of copy contracts run 28 days, so Expires already gives age, and age does not predict price. Re-open only with a use beyond a per-blueprint stat.
31. **Character coverage is a fault line**; resolve inputs per ROW (#1062).
32. **Check the ACTION, not just the number, on another's row** (#1061).
33. **"Already fetched" means the FETCH OPTIONS, not the endpoint.**
34. **The ESI-boundary scan is SPENT** (#1065).
35. **The i18n scan works only for keys that RENDER**; match `t('key')` (#1020).
36. **The "read in exactly one place" scan is NOISE**; do not run it.
37. **Industry/market CONSTANTS are verified; stop re-checking.** Structure
    ME/TE/cost 2600/2602/2601 (Tatara 2721), rig ME 2594, TE 2593, security
    2355/2356/2357, reactor rigs 2714/2713. Un-checkable: SCC 4%, NPC facility
    tax 0.25%, 100 ISK broker minimum; the 50% refine base is disclosed.
38. **Advanced Industry does NOT apply to reaction time**, rightly excluded.
39. **Mining forum REPLIES isn't worth its own scan**; fold into bumped threads.
40. **Mining `docs/context/decisions/` broadly is low-yield** (#537, #538).
41. **`.out-of-scope/` reasons are re-checked; both files are done.**
42. **A snapshot's per-row field can mean something other than the row**:
    `price: contract.price` is the CONTRACT's; a min()/max() reduce makes the
    error systematic (#1076).
43. **`functions/` (Firebase) is swept** (#1076/#1080).
44. **Ask any publisher:** what does it DROP? which field is the PARENT's?
45. **Ask for a COLD READ after your own small sweep** (#1080, #1084).
46. **`scripts/` is swept**; `build-sde.mjs` defects (#1084, #1085) share one
    shape: a baked field narrower than consumers assume.
47. **A proxy is not a measurement**; name the property, then test it (#1085).
48. **A rate divided by a guessed duration is a typed-in estimate**; show
    per-day totals (`20261006-085420`).
49. **The public contract snapshot drops asked-for lines** (only PLEX survives
    as `requestedPlex`); value-vs-asking ranking ranks item-swap bait first
    until #3986's `requestsItems` flag lands.
50. **A fee ESI reports is fixed at install time**; recomputing it today with
    today's adjusted prices and cost index gives a gap that is drift, so an
    "implied facility tax" from a plan-vs-reported job fee is noise (killed).

## Filed candidates

- #6911 SHIP Star Map Find nearest › Reprocessing rows show `~N% tax` at the Character's standing (shown, not ranked; modal helper only; EVE Empire 2.2.0 station finder).
- #6912 NARROW PI Colonies "Mark as expected" for idle factories only, fingerprinted by idle count (slowed/storage/stale/Expiring/Stopped never maskable; Pod Warden 1.0.2 "It's fine").
- #6886 NARROW Market Browser Order Book: opt-in sortable "Re-priced" column, time since `issued` (EVE SMARTS Current Orders; Filled % and Value cut; verify `issued` resets on modify).
- #6887 NARROW Appraisal opt-in Sold/day (hub region 30d ÷ 30; Days to sell cut: 47, #713 shape, Sell now answers dumping).
- #6888 NARROW Market-Wide ISK/day cell flags bursts/rarely demand from `hauling-demand` daysWithTrades (exceptions only, 18; Hide rarely selling checks the average only).
- #6889 NARROW Variations Sold/day only in Trade Hub scope, region in header (lowest reach of the batch).
- #6878 NARROW Star Map Jump Drive Range uses the Route Safety ship's own jump drive (Cat's Eye Lancer/Rorqual ranges; no new classes).
- #6879 NARROW Star Map Find nearest › Agent by division and level, access shown not filtered; needs a decision superseding the agents hold in `20261201-150551`.
- #6880 NARROW Star Map FW layer marks ESI `vulnerable` systems (frontline class cut: not in ESI, inference like `20261201-180908`).
- #6429 NARROW Stock counts units in running manufacturing and reaction jobs (output location must resolve to the market; status pill and alert stay Listed-based; EVE Console Inventory Levels "In Build").
- #6431 NARROW Assets estimate for types with no ESI average price, from the public-contract ask median (N>=5 single-item, shown apart from totals, out of Net worth history; EveSynapse true values).
- #6432 SHIP Open Orders and the undercut notification ignore rivals that are the account's own other Characters' orders (EveSynapse beaten-order).
- #6386 SHIP Owned stock subtracts inputs of the Character's jobs installed after the assets snapshot (MoMa 1.1.5 Stock locations; ESI assets cache ~1h).
- #6387 NARROW Doctrine Fit hub coverage: complete ships the hub's sell orders supply + gap cost (MoMa 1.1.6 Doctrines; freight, build profit, history, own tab cut).
- #6388 NARROW Copy list scaled to a budget, whole units, 10% warning (MoMa 1.1.5 target budget).
- #6282 NARROW Route Safety trip time: "warp to 0 ≈ N · autopilot ≈ M min" for the route ship (gate legs only, skills V, base hull; courier modal cut, no route ship there).
- #6284 NARROW Build Plan "From ore you mine": which ores in the device's mining ledgers (every Character, 90 days) yield each short mineral, plus "Buy these" for the rest. Read-only; no units/m³ plan, Buy ore instead untouched (Ore to ISK's fewest-m³ Build Planner).
- Vyraj: #6199 NARROW LP Store "Spend my LP" plan (instant only, top ~10 offers, shared consumable books, fixed 70% floor; amends `20261030-180139`). #6200 NARROW Market tree "No orders in {Region}" cue (`/markets/{region}/types/`, negative only, no hide toggle, single-region modes only).
- #6165 SHIP Assets select-mode bar totals the selection's ISK + m³ (jEveAssets #575; sum selected items only, column bases).
- #6166 NARROW History: delivered invention job shows "N of M succeeded" (`successful_runs`; jEveAssets #554). Realized-vs-expected rate and cost per copy cut: job carries no decryptor/skills/datacores.
- EVE Empire 1.6.7–1.7.3: #6281 NARROW Appraisal reports a tab-pasted line whose quantity field is text (column inference cut: Meta/Tech Level columns would be mis-read). #6167 NARROW Build Plan "Buy order" material basis pays the placement broker fee (NPC hub only; amends `20260902-202708`). #6038 alt-Character structure search: owner closed not planned (no user ask).
- #5929 NARROW Route Safety: attacker hull classes as "on N of M kills" per gate kill group (eve-gatecheck premium; never sum attackers across mails). Low value, haulers only.

`SHIP` is the hostile review's verdict, not the ticket's fate (#858 carried
`SHIP` and was closed). Check `gh api repos/shawndibble/neocom-desk/issues/<n>`.

- #5866 NARROW, closed not planned: drag-to-resize columns on windowed tables (ECT).
  Owner held it until a player asks; no demand in the repo, picker + sort + author
  widths cover most of it. Don't re-pitch without a player request.
- Small/UI re-sweep of RIFT, jEveAssets, EVE Farm, Omnitool, MoMa, EveLens,
  Adam4EVE, Janice, EVE Tycoon (ready-for-agent, owner-reviewed): #5652 in-game
  asset names; #5653 Dump/Appraisal walk reachable buy orders (range,
  min_volume); #5655 contracts kept a year; #5656 acceptor courier collateral in
  net worth; #5658 SP Farm mark; #5659 LP Redeem ×N; #5660 History By station;
  #5661 PI vs 90d spike/drop; #5663 data age "ESI updates in N min"; #5664 order
  book units/ISK listed.
- EQM 2.0: #5668 NARROW Local list org tally strip over the whole paste (ids
  chunked at 500, zKill cap stays 40, no click-filter; mockups first). #5669
  NARROW D-Scan hull mass floor, J-space only (baked `shipMass.json`).
- EVE Empire 1.6.3: #5642 NARROW PI plans cap sold units at 10% of hub daily
  volume (account-plan candidates sort by price alone). #5643 NARROW Route Safety
  kills-ahead alert (desktop, foreground, spike first). #5644 NARROW search: any-
  order word prefixes, digit = numeral, dash-free systems. #5645 NARROW Build Plan
  "Used by" on a bought material. #5646 NARROW Item Detail "Made from".
- #5601 NARROW Assets Items: Category/Group filter + Blueprint copies toggle (RIFT's All/Any builder, saved filters, meta/tech/volume dropped). #5602 NARROW Wallet Journal: counterparty filter from a line (RIFT's top-counterparties rollup left as a human decision; the drill is the interesting part). #5605 NARROW Assets-only place nicknames (app-wide killed: no shared place renderer; resolver injection leaks to Communities' library push).
- #5327 NARROW Build Plan "input costs moved in 7d" line (EveBoosters
  Material Influence Explorer, Build Plan only).
- #5134 NARROW Build Plans "Buy ore instead": compressed ore bought and
  refined vs buying minerals, cheapest/lightest only (Omnitool, MoMa).
- #5128 NARROW Net worth "In contracts" layer (EVE Farm). #5127 NARROW LP Store
  Sells/day column (EVE Farm). #5007 SHIP Sale Profitability on a Sell-now basis.
- #5006 NARROW Skills "Who's closest" (EveLens #137). #5002 NARROW Overview
  Market Trend widget (eve-exchange). #4736 NARROW Transactions missing-margin
  reason + uncosted-revenue total. #4550 NARROW Fitting set, netted shortfall.
- #4530 NARROW Corp Projects tab (EVE Console). #5974 NARROW Stock counts own-contract stock as Listed (EVE Console Inventory Levels). #4022 NARROW Appraisal reads
  grouped quantities (Janice).
- MoMa batch, ready-for-agent by owner override: #3991 Open Orders
  work-through, #3985 slot-aware schedule (#3988 splits, ready-for-human),
  #3992 group claims, #3993 order-book walk, #3986 → #3989 below-market
  contracts, #3994 vs 90d, #3995 History totals, #3987 → #3990 invention as a
  Blueprint Acquisition tier.
- Earlier NARROWs: #3791 Market-Wide invention note, #3792 fit-diff on hover,
  #3793 Assets copy with quantities, #3796 Local "new since last paste", #3797
  contract-expiry alerts, #3798 History "By item", #2390 Certificates tab,
  #1091 contract completion/failure notices, #3908 Where the ISK went panel
  (#3914 daily chart, #3915 phone rows), #3910 "Your Characters" fit stats.
  #3909 SHIP wallet archive. #1092 bug: courier countdown shows offer expiry.

**Owner-rejected, do not re-pitch without new evidence:** #643 restock points;
#722 unowned-blueprint coverage; #725 PI Production Run/Log (no PI cost basis);
#822/#827/#925 Skill ROI panels; #858 Quickbar unrealized P&L vs typed cost. #5797 Quickbar sold/day (the Quickbar row is too narrow for another figure).

- Omni/Scanner/Canopus/EQM/Retroindustry thread sweep: #5853 NARROW Open Orders
  headline totals the gross ISK listed on sell orders and held in buy escrow
  (filter-aware, no net-of-fees; the reviewer's KILL on the drafted net figure
  stands).
- Nov 5 thread re-sweep (EQM 2.1, Industry Scanner 1.1.7/1.1.8, EVE Empire 1.6.6, Omnitool My contracts/Assets): #5990 NARROW Ranked panel ranks owned reaction formulas (Ranked-only, Reaction Location gated; Market-Wide cut for no demand evidence).
- Nov 2 last-24h sweep (Omnitool, ECT EVE Assets 3.0, EVE Omni 5.5.1, EVE Empire 1.6.5, Industry Scanner 1.1.6): #5870 NARROW Price History "Orders per day" divides by traded days, not range days (moving-average half cut: index vs calendar window needs its own decision beside `20260910-091729`).
- **Abyssal:** #5800 SHIP Improve keeps fitted mutated modules (probe first;
  swap helper drops the roll). #5801 NARROW rank owned rolled modules by fit
  effect (no MutaMarket estimate in the ranking, top 8 cap). #5802 NARROW
  filament cost line in the run planner (weakest).

**Open ordering:** #1048 before #1058; #1050 blocks #1068; #1051 blocks #1084.
Other open: #642, #718, #819, #821, #824, #880, #926, #1015, #1017, #1018,
#1026, #1040, #1043, #1061, #1062, #1065, #1074, #1076, #1080, #1085.

- **#5879** mail mark unread + Select mode (NARROW). **#5880** mail delete (hostile
  KILL, owner overruled; confirm + existing Mail organize Permission).
  **#5881** custom label tags, read-only (NARROW; no "Label as": ESI replaces the
  whole label array). **#5882** mail storage trim: draft expiry firm, body
  prefetch/retention cuts as human decisions. Mockup: `mail-organize`.

## Killed / dropped candidates (never filed)

- **EVE SMARTS leftovers:** hub refine-snipe scan (KILL: hour-old R2 books vs minutes-long snipes, same top rows for every user emptied by the first buyer, ~few % reach; Appraisal refine-vs-sell and Below market cover the rest); Build Plan materials share-of-cost column (KILL 3/47: sort by Total answers it, errand sections make the denominator partial); order-book Filled % (47: lifetime ratio tracks size) and Value (3); Stock Targets Days left (48: typed share, region≠station, Listed-vs-target status by design, #643); Open Orders days-to-clear column (#713 not_planned). Covered: queue days (`computeSellThrough` counts units ahead), buy-order range reach (`buyReach.ts`), haul manifest by hold + wallet (`haulingFill.ts`), Production Scanner (Market-Wide `iskPerHour`/`iskPerDay`), Depth Ladder, CSV export. Collector-only (1/14, station-trading finder kill): Margin & Fill Time, Order Queue, Reprice Clock, Restock Radar, Off-Hub Demand, Station Specialties, Consumption Hotspots, segment/station/category performance, buy-order scrap scanner, buy-order haul acquisition. Linked A–D panel channels: kill-test 3 (modular grid). Lesson: sweep a data-rich tool data point × our table, not report × page; `hauling-demand` R2 gives sold/day + daysWithTrades for every type in a hub region in one fetch.
- **Cat's Eye leftovers:** dockable-landing preference in the jump way (KILL: JF/capital few %, citadel cynos not in NPC data, panel lists stations, a station can be a stop `20261024-105612`, jump way is a fact not ranked `20261009-032719`); planet types in the map panel (PI Map finder #2631); busiest-systems legend list (the colour layer is the answer); route copy as text (EVE chat doesn't link names; page link carries stops). Covered: safer/shortest side by side, avoid list, Thera/Turnur routing and signatures, saved routes, system notes, LY per jump, hub prices/order book/hub-to-hub/thin-market guards. Off-remit or kill-tests: gate-camp red/amber verdicts (Gate kills are conditions), kill-time heatmap (`routeKillTrend`), coalitions (per-alliance sov decision), 7d/90d pilots on kills (1), Pochven exit odds, sov ADM/vulnerability windows, shared drawing rooms, Lancer-stop avoid.
- Route planning: avoid a region/constellation (KILL: Prefer safer covers the highsec case; rest is low/null minority; `sync.avoidedSystems` is system ids only, `20260930-153212`; ESI 1000 cap); FW-warzone/sov-holder avoid (Prefer safer; null niche); wormhole-effect warnings (niche); fleetmates on a shared route (server, non-ISK); friendly-citadel/cyno-beacon capital landing (niche); camp-aware routing (pod-kill avoid + gate kill tags); "when is it quiet" heat map (`routeKillTrend`, intel).
- jEveAssets 8.2.x: stockpile blueprint materials (Build Plans + Group shopping list), remembered sort (declined, 20260907-092320), table padding (DESIGN density-first), filtered-to-zero cue (EmptyState Reset filters rule), Academy/Aberrant meta (in `variations.json`), PLEX vault (no ESI), asset treemap (kill-test 3), reaction recursion (kill-test 6).
- eve-gatecheck gatecamp finder (map-wide zKill, combat intel off remit; camp radar PARTIAL); war-target intel (no ESI corp war list, decision 20261021-140400; Pilot Lookup covers per-pilot); waypoints (shipped, 20261003-175151).

The reason is what stops a re-pitch. Numbers are kill-tests.

- Column reordering (ECT thread): changes the meaning of ~37 stored id lists, hide + sort
  already cover it; if ever built it lives in the Columns picker, never header drag.
- **By kill-test.** **1**: hub arbitrage/trade finder (`hubHaulGaps`), corp
  buyback/payout split, EQM Corporate Exchange, dd24tool.de, route sequencing
  (also 14), OCR appraisal, structured WTS/WTB board (TradeRelay). **2**: bulk
  relist/buy queue, keybind reprice helper, Gamelog/Abyss timer/cargo watcher.
  **3**: depth chart, Gantt, Working Capital Locked, build-tree viz, Open
  Orders slot ceiling, hull demand board (needs a killmail ingest). **5**:
  cost-index watch, build-cost history series. **6**: multi-hop reaction chains;
  public contract browser/sell-advisor (ADR 0013); corp-placed order split
  (residue: `watchCandidates` books a corp sell as personal; a "Corp" chip).
  **7**: asset staleness. **8**: Appraisal Portfolios chart. **9**: player-
  structure pricing; Order Floor standings in the broker fee (`fees.ts` takes
  standings but `read_standings` is not in the scope set, so the fee always
  shows standing 0; kill is scope + consent UI against a ≤0.5pp swing).
  **10**: station-trading FIFO P&L, Production Run cost from wallet purchases,
  own-loss replacement matching. **11**: LP redemption ledger (no ESI log),
  journal activity groups. **12**: PI Advisor arbitrary-system search. **13**:
  Moon Survey/Metenox estimator in any framing (#859, do not re-file), EQM
  HyperNet, Omega self-funding (price in neither ESI nor SDE). **14**: Market
  Movers. **16**: product volume + haul distance; pricing the haul at the
  courier going rate. **17**: PI haul-out volume, misrouted-factory alert,
  colony staleness, buffer headroom. **24**: `refineUnitsLeftOver`, Compare
  Hubs unpriced disclosure, Production Log double-sale detection (watch: an ESI
  order↔transaction correlation makes it proposable). **32**: Production Run
  using `IndustryJob.cost`. **47**: ratting ISK/h, optimizer score, swing
  scanner.
- **EveBoosters.com** (28-video series, fully watched): 40 tools, every one
  maps to a built module or a closed class. **Market Seeding** (busy systems
  with no market): kill-tests 46, 3, 9, 16; premium unmeasurable, nothing
  per-station in ESI. **Manipulation Detector** (cornered supply): public
  orders carry no issuer, so "one seller holds N%" is a guess; book walk,
  `classifyOrderDepth`, `vs90d`, `sellThrough` already say the honest part.
  **Master List** (drift since ticked): #858 rejection, Market Trend widget.
  **Material Influence Explorer** market-wide: kill-test 14 (one history call
  per type), only #5327 survives. **Plot a Course** (kill-scored route):
  `routeSafety.ts`, decision `20260912-165245`. **PvP set** (Compare Targets,
  Wardec Targets, Hunting Grounds, PvP Overview, Live Killstream, Warzone
  Board, Universe Map): killmail crawl (1) or non-ISK. **Wormhole Finder**:
  the J-space weak gap above. **SP Market**, **PI Planner**, **Planet Finder**,
  **Where to Build**, **Industry**, **Appraisal**, **Station Trader**,
  **Margin Finder**, **Arbitrage**, **Swing**, **Trade/Wealth Planner**,
  **Watchlist**, **Skills order**: built (`20261007-191323`, `pi/`,
  `cheaperNearbySystems.ts`, Build Plan, Appraisal, closed class 3, Quickbar
  alerts, #822/#827/#925).
- **Reach (few players):** Equinox skyhook reagent/theft tracker (needs a corp
  role in a sov corp; `esi-structures` scope group missing, kill-test 9; 13
  does NOT apply, the first candidate to reopen if a sov-nullsec audience
  appears); Asset Consolidator and EVE Console buffer management (second-
  account/null scale); Metenox.
- **On remit:** "can this character fly this fit"; Compass/EVE-NAV capital jump
  planning; Eve Supply Chain; EVE MCP Server; abyssal pricing (`unpricedRows`);
  Skill Extractor ISK/hr; Corp Wallet by division; ship insurance lookup (a
  fixed fraction of hull value; the Production Log takes `insurancePayout`).
- **On merit:** Skill ROI in any framing; starter-plan library (rots on CCP
  reworks); Certificate grades in Skill Compare; lagging-skills audit; cross-
  plan material reservation (`20260909-212724` rejected an allocation solver);
  hand-entered cost basis; per-order undercut timeline (→ #1018); BPC price-
  trend badge; hauler trip-count estimator; price-history %-change; Build Plan
  → PI link; mining-ledger opportunity finder (#819); PI layout template;
  research/copying planning (`.out-of-scope/blueprint-job-planning.md`);
  invention planning (`.out-of-scope/invention-planning.md`, reopened as #3990);
  no-buyout auction exclusion; reprocessing implant (false precision); multi-
  format sale post (Appraisal Copy sell list covers it); "Need Hauling / Need
  BP" status; wallet top/flop and weekday heatmap; hauling top-routes list;
  quiet hours/digest (#2871); "still not fixed" reminders.
- **EveWebMail (mail + push PWA, swept):** unified inbox (#2867), quiet
  hours (#2871) and digest (#5747) all shipped. Dropped: mail delete (2026-09-10
  decision keeps it out of scope; not ISK) and a Discord webhook channel (CCP has
  no webhooks, needs a stored secret; notifications.md Q1).
- **Assets/Appraisal leftovers:** CSV Value/Location columns (ESI average price
  only, `20260929-085650`); bay in search trails (label fix); "which of ALL my
  ships can pass" (#2906 shipped one); Market-Wide reliability popover (#3071);
  Janice seeds shipped (#33/#24/#48/#26/#25/#43/#44), ISK/m³ column and per-row
  exclude killed, compress-ore action (`20261006-185915`); copy in-game import
  format (shipped, `20260924-131419`).
- **Order-problem alerts** (undercut/below-floor): the Open Orders decision
  defers them and `marketOrderFilled` is feed-only, so an undercut can only be
  a feed row duplicating Open Orders; detection needs competitor prices. Only
  revival: `belowFloor` alone, Production-Run-linked, station scope, feed-only,
  after the cost-basis work.
- **Station-trading margin finder (same-hub Hauling mode)**, re-pitched after
  the R2 hub-books snapshot: still dead. History can't split buy-side from
  sell-side fills, so "units/day" for a two-sided flip is a guess; an hour-old
  book is useless for a 0.01-ISK war; one top-10 per hub for every user is the
  self-defeat `haulingMarket.ts`'s header argues against; spread/after-fees
  already ships (`compareMargin`, Compare drawer). Reopen only with per-minute
  books or a side-split fill series.
- **MoMa 1.1.x kills:** per-material multi-hub purchase with freight (Move plan, Haul route, Appraisal multi-hub answer "cheaper elsewhere"; top-few-percent reach); T3 invention via relics (invention ships Tech II only, decision `20261016-193712` did not reject T3, killed on reach ~5%; reopen on demand); region market stats by ISK traded (Market browser all-regions view, Price History 4-region compare, per-region units/day object; structure volume not crawlable); daily-volume-over-trading-days bug (already divides by the whole window, `averageDailyVolume`); vs-1Y-low / falling-knife filter (`vs 90d` ships, no swing tab); contracts-to-accept row (not verified against the contracts poll domain; low reach).
- **MoMa leftovers:** station-trading flip finder (no new tabs; Hauling's 3-pass
  scan if revived inline); compressed-ore buying as a facility-rate model
  (structure rates out, `20260906-180034`; #5134 is the narrowed shape); guided
  tutorial; merging the Group Owned Overlay into claims (`20260909-212724`).
- **EVE Market Tool:** "mined vs sold" gathered items (fungible ore), hand-
  entered pending-sale cost, extractor ICS feed (needs a server), HyperNet,
  abyssal roll scanner.
- **eve-exchange leftovers:** PLEX-only chart, ISK traded in PLEX, per-hub
  injector widget (InjectorFacts), free-form picker and indexed-to-100 chart.
- **Issue-tracker leftovers:** busy-blueprint-counts-as-owned (jEveAssets #516;
  we read `/characters/{id}/blueprints`, verify one live Character first);
  per-structure industry tax split, job-done digest, find Characters by
  capability, gas sell-vs-react, strip charges on EFT export (weak or covered);
  hauling cost in a Build Plan (rate cards go stale).
- **EVE Farm leftovers:** LP Purchases lots (journal row has no offer or
  quantity; matching is a guess, decision `20260924-001906`); LP per Day
  calendar (points cache ~1h, spend between reads invisible); In production
  net-worth layer (books profit before the sale); month-end item snapshots,
  Best-item tiles; Gamelog NPC kills, Abyss timer, aggro voice (client reads).
- **Eve-Omnitool leftovers:** Collection gaps (unowned blueprints per group:
  SDE-wide list, no decision value, collector minority); Hubs on route (thin
  filter over Hauling Trip Plan; cheap fix is hubs as optional Trip Plan
  stops); gate-camp check, D-Scan, live map (intel, kill-test 2).
- **IntelParser leftover:** per-pilot cyno/hot-drop/bait/FC chips on Local rows from zKillboard stats (non-ISK, thin; only revive if intel gets asked for; EVE Threat Checker re-pitches it with capital/Black Ops detection, Known Associates, last-3-loss fits, bling kills and EveWho corp/alliance expansion: same verdict, and EveWho is a third-party roster, not ESI).
- **EQM 2.0 leftovers:** saved org red-list (a −10 contact on the corp/alliance
  does it, synced); typed-in recons on D-Scan (flips an evidence Read-out, 47);
  Local share link (Firestore cost, audience already sees Local); regroup Local
  by org (`20261008-143948`); intel dossiers/sightings, battle reports, ship/
  industry reports, fleet assignments (corp or cross-player, 1); appraisal
  5-day regional trades (item detail price history); PI checkpoint sim (17).
- **EVE Empire 1.6.7–1.7.3 leftovers:** 1.7.2/1.7.3 all covered: mining simulator (Fittings Mining section + Compare + Improve; multi-pilot fleet = second-account scale), BPC price from contracts (`assetCopyValues`), Hangar tick-to-value (Assets tri-state selection), contract contents value (contract detail modals), fill missing prices (Build Plan Price override field), cost before fees (Sale Profitability), PI spare capacity (`goalPlan` spare slots) and P1 buy (buy tiers), multi-target stock double-count (one shared owned pool), Fractured Skies hulls/rigs (dogma bump #6157); per-tool Buy/Sell hubs and EVE Ref history source (infra). Earlier: unrefined (alchemy) reaction refine value (KILL: <5% reach, Build Plans exclude refining per `docs/features/industry-plans.md` and `20261025-175221`, Appraisal covers it); per-blueprint remembered ME (covered: owned blueprints + `assumedMe`/`assumedTe`); NPC-station cost index default, What to build volume-capped ISK/day (`iskPerDay.ts`), cash to start (`buildCost` column), skills per pilot (#1062), LP required items depth walk (`redemptions.ts`), LP store ranking, stock low alerts (`pollDomains/stockTargets`), mining raw/compressed/reprocessed (`miningTax` valuation), courier due alert, Orders "Needs you", Results log: all covered; reaction chain diagram (3); PvE Activity ISK/h, live mining from game logs, overlay (47, 2, non-ISK); PI plan file share, multi-product spread (#5642 cap covers the market-share half); central Prices page, untraded marker, favourite hubs, folded phone filters (infra/cosmetic).
- **EVE Empire leftovers:** in-game PI template export (unbuilt plans have no pin
  geometry; CCP's JSON is undocumented, 13); virtual pilots (alts dropped with the
  Advisor, #2619 not-planned, what-ifs never in a plan, 47); setup capital/payback
  (pin costs are client constants, 13/20/47); "now" lines on price history (3);
  owner name on the "You" glyph (`20261010-100912`); incursion influence bar (3);
  killmail attackers table (remit; residue: a per-kill zKill link in
  `KillmailBody`); search initials "lse"/"dc2" (lose to substring hits; shorthand
  needs an alias table that rots); extra-BPC advice (`20261020-081407`). Already
  covered: side-by-side routes, snooze, widget reorder, per-page pilot filter,
  journal↔transaction link, skill bars, refresh buttons, history chart.
- **Small/UI re-sweep leftovers:** implants net-worth layer (destroyed on
  removal; Clones shows value); net-worth change/share (Overview widget has it);
  contract buys in Open Orders cost basis (breaks wallet buy/sell symmetry, 41);
  hide-ISK streamer mode (427 formatter sites, leaks; 19); Build Plan spare-run
  value (25, 47); PI Colonies export (17, 47); order-modify countdown (orders
  cache 1200s); region sells/day in book heading (scope mismatch); Janice
  shipping/collateral (47); A4E crawls (1, 14). Lead, unverified: FW industry
  bonus (EVE Tycoon calculator field); check the current mechanic first.
- **Forum last-year sweep leftovers (all KILL):** per-item second manufacturing station, Retroindustry v0.11.42 (capital builders only, ~5% reach; Reaction Location exists only because reactions are a different activity; new synced plan field on shared Firebase; two plans is the workaround; revisit only on real demand, then only "final product on 2, rest on 1"); stale-ESI-average cue on Assets/Net worth (needs a hub aggregate per stack, noisy for modules/BPCs, 7; probe first); trip time on Hauling rows (Route Safety `TripTimeLine` answers it, 16/48); "N injectors I hold finish the plan N days earlier" (one forum ask, `injectorFacts.ts` covers the cost side). EVE Market Tool Nov updates (invention in scanner = `invention-planning.md`; >5x price flag = `20260929-055141`; calendar feed = `calendarExport.ts`; corp structure import = `20260905-004207`). evemarketpro.org still dead (HTTP 530).
- **Retroindustry leftovers:** Transactions "N journal sales not listed yet" count (KILL: `DataAgeBadge` + wallet `lagNote` exist; transactions are page-capped, so old journal lines false-positive); ISK/7d column (units shipped as #5797); traded types missing from the SDE (SDE refresh cadence, names resolve via ESI); net worth sell/escrow/contracts/jobs layers (shipped, #5128); frozen saved-plan figures (Production Run is the snapshot); Map overlays (intel; cost indices covered). Canopus: Abyss planner, trial skill levels, kill radar, AI assistant = non-ISK or client-reading.
- **Thread-sweep leftovers (Omni, Industry Scanner, Canopus, EQM, Retroindustry):** plan-vs-reported job fee / implied facility tax (49); Open Orders net-of-fees total (no fee engine under `src/engine/market`; 27, 30); Storyline/Cosmic production tab and gas site picker (niche reach, hand-kept mission data; unverified beyond that); Freelance Jobs board filters (ESI projects are corp-scoped, `getCorporationProjects`; the member's own projects are in Opportunities, #4786); "gain vs selling directly" for own reaction/gas material (`ownedStockSale`, `oreDecision`; gas sell-vs-react already weak); PI storage as owned stock (17); Industry Report/Inventory Report share links, ship analytics over time (1, 5, 7); PLEX FIFO ledger (10); HyperNet; wormhole mapper (weak J-space gap above); setup role picker (rail defaults are settled, `20261009-230259`). Already built, don't re-pitch: reactions apply no ME (`computeBuildPlan`), invention base ME2/TE4 (`INVENTED_BASE_ME`), an omitted history day is a zero (`averageDailyVolume`), infrastructure hold in hauling (`cargoHolds.ts`), max buy price / min margin (`haulingPlan`), J-space cost-index override (`costIndexOverride.ts`), Assets jumps away, net worth keeps stale characters out of the day's row (`20261008-081039`).
- **Nov 5 sweep leftovers:** EQM Receipts / market-run reimbursement report (KILL: corp-logistics niche; shared links need a server; SRP, Hauling, Shopping list cover the rest); stale-settings banner (KILL: Opportunities `needs-refresh` + content-keyed cache exist); BPO price off per run (covered: blueprint acquisition tier, `breakEvenRuns`); job-cost formula, margin = profit / revenue, sell-now without broker fee, outbid in structures, m³ column, contracts kept a year (#5655), Omnitool Assets screen: all covered; Empire compressed-gas buy and Omnitool Mineral optimizer: niche/killed; EQM Journey, Matchups, headcount, battle kills, Empire overlay: non-ISK.
- **Nov 2 sweep leftovers:** Omnitool Mineral optimizer (KILL: Ranked + "Use my stock" #2847, `ownedStockSale`, #5134 cover most; a solver must mirror every pricing-basis change; small audience); ECT installer-on-corp-jobs (Active Jobs) and assets jumps sort (`jumpsAway`) covered; Omni infrastructure hold (`cargoHolds.ts`) covered, maps/wormholes non-ISK.
- **Vyraj leftovers:** R&D agent RP/datacores panel and agent finder (KILL: deferred in `docs/plans/feature-parity/briefs/I-niche-tabs.md` #7; 100 RP + 10k ISK per datacore is a client constant, 13; new scope re-consents everyone; small reach). Covered: decryptor comparison (invention tiers), free PI slots (Interplanetary Consolidation nudge), "realistic" ISK/LP (Traded Price Ceiling), LP traps (Low volume tag, ceiling), owned turn-ins, ledger ore/mineral value, compressed-ore target (#5134), instant-buy→instant-sell table (`hubHaulGaps`), What's missing (shopping lists minus owned), escrow (#5853); Intel Jita screens (class 3).
- **Ore to ISK leftovers:** BPO copy-and-sell verdict (KILL: the decision against a "nearest tier" guess, `20260930-120122`; `.out-of-scope/blueprint-job-planning.md` is "no", not "not yet", with copy-fee cost basis unverified; asks ≠ sales; BPC Sourcing already lists offers); ended-order Results (owner removed Ended orders, #3692); Inflated/Dumped/Quick/Slow/Tight/Wide badges (`tradedPriceCheck`, vs 90d, spread); Build vs Sell materials (`profitBasis` `sellValue`); Blueprint Payback/"Never +x%" (`breakEvenRuns`, break-even price); Haul Planner (move plan, max ISK per haul `20261025-111206`); route Watch List and red alerts (#5643; location polling); Ore Database reverse lookup (Buy ore instead, #6284); competition ▲/▼ vs a week ago (8, 3: Order Depth + price trend).
- **OMIP leftovers (nothing filed):** corp structure fuel/attack/state notices, moon-mining tracker with tax % and alt grouping, wallet journal per-day sums by ref type, industry jobs with a progress filter, contracts with item drill-in = all built (`CorpStructures` fuel plan, Corp Tax Book + `CorpMoons`, `journalDailyFlow` + `IskFlowChart`, `activeJobColumns` progress sort, `pollEveNotifications`). Main/alt rollup of corp kills, losses and bounties per month: corp-leadership reporting, not the ISK pipeline (killmail crawl, 1; `/corp/members` is the roster); ESS/bounty payouts are already in the Corp Tax Book (`payouts.ts`).
- **404 Flight Deck leftovers:** Survey "With my ship" first-scan pace/ETA (KILL, hostile review: the Survey is a fleet/moon-op board and the second scan lands in minutes; `20261006-085420` and `20260909-204328` refuse a modelled per-hour figure; fit pace x volume left is a division of numbers already on screen, 3; ignores other miners, warp, hold limits; only defensible shape would live in the Fittings Mining section, solo best case, still leaned against); ME 8/9 auto-cap and research cost in net profit (settled, `.out-of-scope/blueprint-job-planning.md`: research has no priced output and activity 3/4 cost basis unverified, 13).
- **Dec 1–3 sweep leftovers (Empire 2.1/2.2, EveSynapse 1.0.6–1.0.7.1, Cat's Eye 2.x, EQM 2.5, Pod Warden 1.0.2):** SP history chart (KILL: Skill ROI direction #822/#827/#925, near-linear, no backfill, net-worth-row coupling); Empire two-hub split with shipping (MoMa multi-hub kill), BPC job split (`jobSplit`, `copyRuns`), who can't run (#1062), per-pilot Use in, alchemy fee, reaction ISK/slot-day (#5990), PI supply-runs-out alert (17), built-vs-plan diff (Colonies/Advisor), When I earn (killed), Who earns/net by day (Where the ISK went, `journalDailyFlow`); EveSynapse unified Ask/Bid depth pricing (book walk #3993, `tradedPriceCheck`), out-of-range buy orders (#5653), BPC/contract corpus (30, 51), Not-public structure marker (courier endpoint `unreadable` lookup); Cat's Eye movers/volume spikes/heatmap (14), mineral index (#5002), MER ISK supply (off pipeline), profit per jump (`hubHaulGaps`, 16), route share link (killed); Pod Warden grouping by pilot (ColoniesTab), feed hide (alerts dismiss), re-check after cache (colonies poll domain re-polls); EQM duplicate draft (Build Plan duplicate); Omnitool skeletons (plumbing).
- **Housekeeping only:** Mining Yield `specialisationLevel: 0`, dead i18n keys.
- **RIFT ratting rollup** (kills by faction/system, ISK per kill): per-line `BountyFactionSummary`/`killsByFaction` exists; a bounty line's ISK is shared across NPC types, so per-class ISK is an estimate. RIFT daily-goals tab: ref-type breakdown + `dailyGoalMessageIdOf` cover it. "Open ship in Fittings" from Assets: shipped (`assetShipLocation.ts`).
- **RIFT What's new leftovers:** freelance jobs (#4609), cost indices (`cheaperNearbySystems`), skyhooks, clones, LP totals = covered; PI time seek = kill-tests 3/17; intel, overlay, chat, combat/log alerts, settings copying, map markers = kill-test 2 (client-reading).
- **Abyssal leftovers:** roll odds/headroom/mutaplasmid cost calculator (KILL:
  MutaMarket ships one; "best roll" is a near-zero-probability corner; uniform-
  roll maths unverified); "search MutaMarket for similar" link (KILL: a Fitting
  has no item id, no verified URL scheme, Pyfa #2617 unresolved); contract roll
  filters (ADR 0013); run logging / ISK per hour (Abyss Tracker, Abyssal
  Tactician; Abyss timer already killed); spawn kill-order guidance (no NPC-
  per-spawn data, decision 20261016-085801 excludes it).
- **EVE Console v0.9.7–0.9.19 leftovers:** 0.9.19: intel tool/alarms, gate camps, Battle Report, map marks (kill-test 2); layouts, chat clients, themes; Scheduler/Slack/web-store posting (write-side); worklist priority and per-rule tasks (buffer scale); "Since poll" assets (#6386 input, #6429 output); copy/research job ME/TE (not on the ESI job). Earlier: Worklist/station levels/hauling plan (buffer management, second-account scale); Mercenary Dens, Corp Structures fuel/fit alerts, cost-index history, Stock cost column, slot-aware schedule, transaction dedupe (`uniqueTransactions`) = covered; moon notification reprocessed value (KILL: reach, kill-test 13); Indy Parks Compare / System Index (picture of data on screen, kill-test 3); custom colour themes (cosmetic, DESIGN.md owns tokens); mail store/web store/Discord posting (write-side, kill-test 2); plan-vs-reported rig bonus (49).

- **EVE HUD and EveSynapse leftovers:** HUD jobs-ready/order-expiry alerts (job-ready notifications, #3797), 7-day order average, per-day wallet by source, mining by ore/system, assets by ship, modular second-screen grid (kill-test 3), chat/Local/combat flash/autopilot (2). EveSynapse: wormhole-effect fit picker (KILL: niche, hand-kept id table), startable-from-hangar blueprints (#2847, #6382), Run Loss from killmails (manual Run Loss `20261008-000350`), Spread Scanner/Tradefinder/Top Stations/Trends (1, 14), Baskets (Quickbar), intel/killboard/sov/corp groups (non-ISK or 1).

51. **The board is already a pooled sample.** 91% of copy contracts run 28 days, so today's snapshot holds ~4 weeks of asking prices. Measured over ~46h of EVE Ref history: pooling adds 1.3 points of 3-peer coverage (87.5% to 88.8%) and leaves the peer median unchanged; the single-snapshot median moves 0% at the median, 13.5% at p90 per day. Killed: history to smooth or widen the median or cheapest price check. The cheapest peer sits at 0.74x the median (0.33x at p10), so a "best price" floor needs trimming against trolls.
52. **Check ESI `/markets/prices` before a capital valuation**: Avatar, Ragnarok, Erebus and ~350 types over 100M have no `average_price`, so Assets shows a dash; an ask-median estimate stays out of Net worth history (`20261016-105151`, #6431).
53. **Own-alt blind spots**: grep the own-account set (`ownOrderIdSet`) against the grading code, not just the UI (#6432).
