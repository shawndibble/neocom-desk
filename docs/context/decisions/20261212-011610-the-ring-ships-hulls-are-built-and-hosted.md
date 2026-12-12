# Scope decisions — The ring ship's hulls are built and hosted by Neocom Desk at full detail

_Recorded 2026-12-12._

- **`scripts/hologram-skins/build.mjs` builds the hulls, their normal maps and the type-to-hull index
  (`ships.json`) in the same run as the skins**, and `@eveshipfit/hologram` is gone. The package took the
  first level of detail at or below 40,000 triangles, so a carrier or a T3 cruiser was drawn from its
  lowest level (about 15% of its triangles): whole panels were missing, the Chimera showed a gap down its
  spine and the Archon's upper pieces floated free. Its file format kept every value in two bytes, which
  cannot hold a full-detail capital, so a higher cap alone was not possible upstream.
- **The cap is 160,000 triangles (`detailedMesh` in `boosters.mjs`, the one place the level is chosen).**
  389 of the 391 hulls the SDE lists are drawn at full detail; the two larger ones (an Angel titan and an
  Upwell structure) take their first level below the cap. A full-detail carrier is about 0.5–0.6 MB.
- **Positions are stored in 65,535 steps along the longest side and values in three bytes** (`hull.ts` reads
  them, `scripts/lib/hologramHull.mjs` writes them). At the old 4,095 steps a two-kilometre hull welded
  points half a metre apart.
- **Everything moves to `hologram-skins/v3/` on `data.neocomdesk.com`; `v2/` is never overwritten.** The
  skins are keyed to the triangle and vertex order of the hull they were built with, so the client that
  reads v3 hulls reads v3 skins, and production keeps reading v2 with the package's hulls until it is
  promoted. Upload v3 before the client change merges to `develop`.
- **The backdrop (nebula cube and grid) is seven fixed files in `public/hologram/`**, copied once from the
  package: CCP has not changed `fitting_cube.dds` in years and decoding its BC6H faces is not worth a
  second converter.
- **The ring draws up to 32 engine glows** (`engines.ts`), placed from the hull's booster items, so a
  capital's nozzles all light up rather than the first eight.
- **The decompressors (`scripts/hologram-skins/vendor/`) are MIT code from EVEShipFit/hologram**, with its
  licence beside them; the readers for the client's files and the SDE reuse this repo's own
  (`scripts/lib/shipSilhouettes.mjs`, `scripts/lib/ccpStaticData.mjs`).
