# Scope decisions — Hub fill and re-price series come from diffing consecutive EVE Ref snapshots (issue #6891)

_Recorded 2026-12-02 · issue #6891._

- **The source is the EVE Ref snapshot the hauling-books job already streams, every 30 minutes, never our own ESI crawl.** Owner decision: the extra calculations are wanted, but a self-run 5- or 15-minute market crawler is not. EVE Ref publishes every 30 minutes (`market-orders-latest`, with a dated history archive), and the one download now feeds both the books and the diff. Rules out a faster cadence and any per-region ESI paging.
- **Only the five Trade Hub stations (`SNAPSHOT_HUBS`) are diffed.** Each run stores every order at each hub as `hub-activity-state/<stationId>.json`, in column arrays (id, type, side, price, remaining, original, issued in seconds, duration). It is plain JSON, because nothing in `functions/` reads a gzipped object back from R2. Measured on the 2026-12-02 20:45→21:15 pair: Jita 343k orders, 15.6 MB; Amarr 6.0 MB; Dodixie 3.2 MB; Hek 1.9 MB; Rens 1.5 MB. The fold adds no measurable time to the ~22 s stream.
- **The classification of an order between two snapshots:**
  - Remaining went down: a **fill** of the difference, priced at the earlier snapshot's price.
  - Price changed, or `issued` moved: a **re-price**, counted once per order per interval.
  - New id: **opened**, and its `volume_total − volume_remain` counts as a fill at its price, since it filled after it was first issued.
  - Gone at or after `issued + duration`: **expired**.
  - Gone before then: **vanished**, with its units. It is never folded into fills, because fully filled and cancelled look the same.
  - The sell side and the buy side are kept apart throughout.
  - The 20:45→21:15 Jita pair had 1,386 sell fills against 957 vanished sell orders, so the vanished bucket is large and must stay visible.
- **A pair counts on the UTC day of its later snapshot**, in `hub-activity/<stationId>/<day>.json`: `{ stationId, day, lastAsOf, pairs, spanMinutes, types }`. Each type is `[sell, buy]`, each side `[fillUnits, fillIsk, fills, reprices, opened, expired, vanished, vanishedUnits]`. `pairs` and `spanMinutes` are the day's coverage: a skipped, unchanged or failed run adds nothing, so per-day rates must be scaled by coverage, never read as zero activity.
- **Snapshots more than 2 hours apart are not diffed.** The new state is stored, and the gap shows as missing coverage. Orders that opened and closed inside a long gap would otherwise disappear.
- **The state is written before the day.** A failed day write loses that pair (an undercount, with coverage short), never doubles it. `lastAsOf` also stops one pair being added twice.
- **Activity runs after the hauling books are published and their state saved**, so a failure there never blocks the books, but it still fails the run so it is seen.
- **Nothing reads the series yet.** After about 14 days, compare each hub's sell-side fills (plus a bounded share of vanished) with ESI's regional daily volume, and record the go/no-go in a decision before any surface uses it. Spot check: Nocxium at Jita filled 2.16M units in one half hour, against 35–81M units a day in The Forge; same order of magnitude. Known limits: 30-minute granularity hides a fill and relist inside one interval; private structures are absent; finder features built on it would hand every user the same list.
