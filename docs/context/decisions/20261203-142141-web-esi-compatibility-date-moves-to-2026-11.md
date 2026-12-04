# Scope decisions — Web ESI compatibility date moves to 2026-11-19; functions date lags (issue #6923)

_Recorded 2026-12-03 · issue #6923. Changes one rule of `20261123-173531-campaign-turn-ins-data-layer-compatibility-date-quiet.md`._

- **The web client's ESI compatibility date moves from 2026-08-04 to 2026-11-19, the newest date ESI lists.** ESI's `/meta/changelog` between the two dates holds only the new SKINR routes (2026-08-18, unused here) and the static `/universe/*` routes retired at 2026-11-19, which the #6922 registry test proves neither the app nor the functions call. No route the app uses changes shape.
- **Cloud Functions (`functions/src/esiClient.ts`) and the build scripts (`scripts/lib/constants.mjs`) stay on 2026-08-04 for now.** Functions are not auto-deployed, so their date moves in its own change with its own deploy. `functionsParity.test.ts` no longer requires the same date: it requires the backend's date never to be ahead of the client's. This replaces the "functions and scripts move with it" rule of `20261123-173531`. _Functions part superseded by `20261203-144302`: the functions moved to 2026-11-19; the build scripts still lag._
