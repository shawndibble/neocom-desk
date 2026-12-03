# Scope decisions — Star Map region view relaxes position2D in the client

_Recorded 2026-12-02._

- **The Star Map gains a region view, a second way in beside the one zoomable map.**
  This replaces "No region-by-region pages" in `20261201-150551`: the player asked for
  EveSynapse's tactical region view, where every system in a region has room for its name.
  It is a view of the same tab (`?region=`), not a page. New Eden stays the default.
- **The region layout is `position2D`, pushed apart in the client.** Each region's systems
  are fitted to a 1000-unit frame and relaxed until no two are closer than `REGION_GAP`,
  anchored to their start places, so neighbours keep their sides. It is pure,
  deterministic and memoised; the worst region takes under 100 ms once. No bake, no new
  data file. EveSynapse starts from the true 3D positions; we have only `position2D`.
- **Left out for now:** gate stubs to neighbouring regions (a border system shows no exit),
  zooming in to enter a region, and the 3D view (#6899). EveSynapse's code is not copied
  (its licence is "Other"), only the idea.
