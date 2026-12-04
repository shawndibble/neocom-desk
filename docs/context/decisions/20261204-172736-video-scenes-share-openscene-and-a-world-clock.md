# Scope decisions — Video scenes share openScene and a world clock; ESI stays per scene (issue #6907)

_Recorded 2026-12-04 · issue #6907._

- **A scene is data plus `openScene`, not a `defineScene` framework.** `world/scene.ts` composes a `Scene` (time, location, overview, settings, route installers, after-open step) onto `openWorld`; the pure merge is unit-tested. V12, V13 and V14 ported on it with V11, so the seam comes from four real scenes. A merge API beyond that waits for a scene that needs one.
- **One world clock.** `worldNow()` replaces `Date.now()` in the shared world; `openScene` and V12's `setState` set it, so generated dates and the browser clock agree. This drops V13's `SHIFT` and V12's private virtual clock.
- **ESI stays per scene.** Each video answers a different slice of ESI, so a single `esi.ts` would be a union of one-off cases. The shared pieces are the world's ESI, `seedWorldAndGoto` (any pilots) and `putRows`/`setSetting`.
- **Not ported.** The sandbox mock page and earlier D/V1R/V6/V7 specs stay in their tarballs.
