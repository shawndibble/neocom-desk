# Scope decisions — Download everything fetches ship hulls, not their skins

_Recorded 2026-12-10._

- **"Download everything for offline" fetches every ship's hull and no skin.** The skins in CCP's material model are about 1 GB (1,731 files averaging 580 KB), up from about 370 MB, which is too much for one button. This replaces the "hulls, skins, decals" part of `20261210-102941-download-everything-includes-every-ships-3d-model.md`; the icons and the rest of that record stand.
- **Offline, a ship whose skin was never loaded shows the plain hologram,** which still opens, spins and takes modules. A ship opened online keeps its skin, because the service worker caches skin files as they are fetched.
- **The hint's size is still written by hand:** about 90 MB for hulls (about 48 MB) and icons (about 40 MB).
