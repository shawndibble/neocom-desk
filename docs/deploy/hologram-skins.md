# When a new ship drops: the Fitting Ring's hull and skin

The Fitting Ring's centre ship is drawn by
[`@neocomdesk/eve-ship-hologram`](https://github.com/neocomdesk/eve-ship-hologram), installed from a git tag
(`package.json`). Its files (hulls, normal maps, skins and the two indexes, `ships.json` and `skins.json`) are
built by that repository's pipeline and hosted by us in the `neocom-snapshots` R2 bucket under
`hologram-skins/v4/`, served from `data.neocomdesk.com` (`src/features/fittings/ring/skinsUrl.ts`). The nebula
and grid behind the ship are the seven files in `public/hologram/`. A new ship or a CCP retexture needs a
rebuild, by hand, a few times a year at most; CI never does it.

## Rebuild and upload

Needs: what the package's [building guide](https://github.com/neocomdesk/eve-ship-hologram/blob/main/docs/building.md)
lists (Node 22.18+, `uv`, about 6 GB of disk), and a logged-in wrangler (`npx wrangler@4 whoami` prints your
email; if not, `npx wrangler@4 login`).

1. Build every hull in a clone of the package at the tag `package.json` names (`v0.1.22` today). Its pipeline keeps converted textures and hull
   shading between runs, and writes the same format as the viewer `package.json` names:

   ```sh
   git clone https://github.com/neocomdesk/eve-ship-hologram.git ../eve-ship-hologram
   cd ../eve-ship-hologram && git checkout v0.1.22 && npm ci
   node pipeline/build.mjs --out ../neocom-desk/.cache/hologram-skins
   ```

   Read the problem lines it prints at the end; the building guide says what each means.

2. Upload from this repository:

   ```sh
   node scripts/hologram-skins/upload.mjs --dry-run   # counts, writes nothing
   node scripts/hologram-skins/upload.mjs
   ```

   It writes the content-hashed folders (`hulls/`, `normals/`, `sets/`, `decals/`, `planes/`, `effects/`,
   `occlusion/`, `stances/`, `warps/`, `turrets/`, `paints/`) as immutable, skipping files already there, then `ships.json` and `skins.json`
   (cached five minutes). The build's `backdrop/` folder is not uploaded: the app serves `public/hologram/`.

3. Open a ship in the ring on `dev.neocomdesk.com`. The service worker caches the content-hashed folders
   cache-first by name and always fetches the two indexes, so a reload shows the new build.

**Never upload a partial build.** `--only <hulls>` writes indexes with just those hulls, and uploading them drops
every other ship.

The files under `hologram-skins/v4/` keep their format and names. A package version that changes the file
format moves to a new prefix (`v5/`) together with the client change that reads it; never overwrite a prefix
that a production release reads. `v3/` stays as it is for clients on package 0.1.4 or older.
