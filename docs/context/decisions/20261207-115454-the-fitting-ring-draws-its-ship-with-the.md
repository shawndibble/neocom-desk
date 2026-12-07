# Scope decisions — The Fitting Ring draws its ship with the EVEShip.fit hologram

_Recorded 2026-12-07._

- **The Fitting Ring's centre is a turnable 3D hull from `@eveshipfit/hologram`, over its own at-rest picture as the poster, in the same pose, with no glide, so the swap is invisible.** Drag turns it, wheel and pinch zoom. It is the full ring only: the compact ring, and any browser without WebGL 2 or any type without a hologram, keep CCP's static render. Rules out a solid, textured hull here: the package carries meshes and normal maps only, so a filled-in look needs its own texture pipeline and a decision on where those CCP files are hosted, which is a later change.
- **The package's `dist/hologram/` (about 48 MB, hash-named) is copied into the build at `/hologram/`, never committed.** It stays out of the service worker's precache, so installing the app does not download it, and loads through a cache-first route (`hologram` cache) as hulls are opened. The library and its `hologram.dat` load with a dynamic import when a full ring mounts.
- **Its code is MIT; the ship data is CCP's** and falls under the same Developer License Agreement as the other EVE art (`public/data-credit.html`).
- **`ShipHologram` keeps its own effect instead of `useAsyncLoad`.** The effect owns a canvas, an abort signal and `showShip`'s WebGL context, so it is a subscription with teardown, not a value load; the runtime it awaits is a memoised module promise that retries after a failure. `hologram.dat` is cached by the same cache-first route as the hulls.
