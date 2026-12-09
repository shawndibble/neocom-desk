# Scope decisions — Decal boxes use scaling as a half-extent

_Recorded 2026-12-08._

- **A decal's `scaling` in CCP's ship data is read as a half-extent, so the projected box is twice that wide in each axis (`pickDecals` in `scripts/lib/hologramSkins.mjs`).** Read as a full width, every logo and marking drew at half its in-game size; the ORE logo on a Hulk's nose panel was about half the in-game diameter. Doubling the box matched the client on the Hulk, checked by eye against an in-game screenshot. Rebake after changing it: the box rows are in `skins.json`.
- **Not changed.** Some in-game markings, such as the "09 HULK" numbering on the Hulk's red panels, still do not draw. That is a separate gap, not a size problem.
