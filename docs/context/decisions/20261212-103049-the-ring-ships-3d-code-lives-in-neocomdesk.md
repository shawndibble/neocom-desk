# Scope decisions — The ring ship's 3D code lives in neocomdesk/eve-ship-hologram

_Recorded 2026-12-12._

- **The viewer (`src/features/fittings/ring/hologram/`) and the build that converts the client's files
  (`scripts/hologram-skins/` and `scripts/lib/hologram*`) moved to the public repository
  `neocomdesk/eve-ship-hologram`, MIT, so other EVE tools can use them.** The app installs it as
  `@neocomdesk/eve-ship-hologram` from a git tag; the tag carries its compiled `dist/`, so the install runs no
  script. It is not published to npm. A change to how the ship is drawn or built is made there, tagged, and
  the tag bumped here.
- **What stays here is what is ours:** `ShipHologram.tsx` (the canvas, the fallback to CCP's render, reduced
  motion), `hologramRuntime.ts` (one lazy `createHologram` for the session), `skinsUrl.ts` (our hosted build and
  the service worker's cache names), `shipModelFiles.ts` (Download everything's list, from the package's
  `/files` entry, which carries no viewer code), the service worker routes, `public/hologram/` and the R2
  upload (`scripts/hologram-skins/upload.mjs`).
- **The package assumes no host.** The viewer takes a `baseUrl`, with no default, and a `backdropUrl`; we pass
  `data.neocomdesk.com/hologram-skins/v3/` and `public/hologram/`, so every URL the app fetches is unchanged.
  Its build writes the backdrop too (`backdrop/`, from `fitting_cube.dds` and `grid.dds`), which a developer
  without our files needs; we keep serving the seven committed files and do not upload that folder.
- **The drawing decisions were copied to the package's `docs/decisions/`**; the records here stay as they are,
  as history. The four about our use of the ship (Download everything, the two-finger turn and tilt, the mode
  change) were not copied.
