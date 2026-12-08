# Scope decisions — The ring draws the hull's own decals as projected boxes

_Recorded 2026-12-07 (issue #7237)._

- **The game places a decal as a box:** each item in a hull's `decalSets` has a position, a rotation quaternion and a size, and the decal is projected through the box onto the hull along the box's local X axis (the smallest scale, and the axis the surface normals measure closest to), with the image on local Y and Z. The ring does the same in its skin shader, per fragment, with the box transform baked into `skins.json`, so the hologram package's re-ordered mesh is never needed.
- **Atlas per hull, not per decal:** `decals/<hull>.<hash>.webp` stacks each decal as a 256 px cell (colour in RGB, the `_t` transparency map in alpha), listed in `skins.json` as `decals` (hull to file and the box rows and axis of each decal, up to 8). A surface only takes a decal where its normal faces the box axis (`|dot| >= 0.35`), so a thin plate does not print through to its back.
- **Only the plain `primary` set, and only items that carry their own textures:** markings, chevrons and the hull-code plate (`BZ-4RD`). Event sets (`visibilityGroup`), kill marks and the faction `primary_logo` decals (whose placement hangs off a `usage` block not read yet) are left out.
