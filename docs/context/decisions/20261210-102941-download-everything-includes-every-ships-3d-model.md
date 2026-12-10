# Scope decisions — Download everything includes every ship's 3D model (issue #7228)

_Recorded 2026-12-10 · issue #7228._

- **The existing "Download everything for offline" button also fetches every ship's 3D model (hulls, skins, decals; about 370 MB) and the icon of every ship and fittable item (about 40 MB).** Offline, any ship must open, spin and take modules, which is what the button is for. This rules out the separate "Ship models" item the issue proposed, and a saved-fits-only subset.
- **Only the button fetches them.** The background Wi-Fi warm never does.
- **The size in the hint is written by hand.** The skin index carries no byte sizes, so update the figure if a rebuild changes it materially.
- **Icons live in their own store, read only when the network fails.** The browsing image cache evicts and expires, so it cannot promise offline use. One 64px copy also stands in for the 32px list icons, which halves the requests.
