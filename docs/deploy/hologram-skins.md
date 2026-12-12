# When a new ship drops: the Fitting Ring's hull and skin

The Fitting Ring's centre ship has two data sources. A new ship (or a CCP retexture) needs one or
both, by hand, a few times a year at most. Nothing here is automated, and CI does not do it.

| Layer | What it is                                                                                                                                                      | Where it lives                                                                             | Updated by                        |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------- |
| Hull  | the turnable mesh, its normal maps, the backdrop and the type-to-hull index                                                                                     | the `@eveshipfit/hologram` npm package, copied into the build at `/hologram/`              | bumping the package               |
| Skin  | the albedo, material, gloss, paint-mask, dirt and glow textures, the decal atlases, the plane and effect textures, and each faction's materials and glow colour | `neocom-snapshots` R2 bucket under `hologram-skins/v2/`, served from `data.neocomdesk.com` | `scripts/hologram-skins/` (below) |

Decision records: `docs/context/decisions/20261207-115454-the-fitting-ring-draws-its-ship-with-the.md`, and for the
shading model and the file layout, which replace that record's, `docs/context/decisions/20261210-123812-the-ring-ship-is-shaded-by-ccps-own.md`. The lighting, the tone curve and
the painting of each hull area are in `docs/context/decisions/20261210-171719-the-ring-ship-is-lit-by-the-games.md`. The forcefields, haze and
floodlight pools (CCP's plane sets) are in `docs/context/decisions/20261210-180848-the-ring-ship-draws-ccps-plane-sets.md`. The energy sheets, arcs and
flares of the SoCT hulls (CCP's child effects) are in `docs/context/decisions/20261211-104650-the-ring-ship-draws-the-soct-hulls-energy.md`. The point lights on the hull are in `docs/context/decisions/20261211-124108-the-ring-ship-is-lit-by-its-own.md`. The turning parts are in
`docs/context/decisions/20261210-211331-the-ring-ship-turns-the-hulls-spinning-parts.md`.

## What a player sees while a layer is missing

Each layer degrades on its own, so nothing breaks while you catch up:

- **No hull for the type** (`hologram.ship(typeId)` is undefined): the ring shows CCP's static render.
- **Hull but no skin** (the type is not in `skins.json`, or its hull has a different number of parts than the
  skin lists): the ring stays the hologram.
- **Skin but a material file the build cannot read:** that material is drawn as plain grey and the build
  prints a `drawn as plain grey` line. A faction without a `Primary` area or a colour set gets no skin.
- **Skin whose `areas` list does not fit the hull** (the package's hull and the skins were built from different
  game builds): every area is painted with the `Primary` materials, so glass and sails take the hull's paint.
- **Skin without `planes` or `planeTints` for the hull, or a plane texture that fails to load:** that plane set
  (a forcefield, its haze, a floodlight pool) is not drawn; the rest of the ship is unchanged.
- **Skin without `effects` (built before them), a hull or faction it does not list, or an effect texture that
  fails to load:** that effect, or that layer of it, is not drawn; the rest of the ship is unchanged.
- **Skin without `occlusion` for the hull (built before it), a recess-shading file that fails to load, or one
  baked for a different number of vertices than the package's hull:** the ship is drawn with no recess
  shading, as before it existed; nothing else changes.
- **Skin but a set's surface file is missing or fails to load:** that part is drawn with a plain surface
  (mid gloss, no paint, no dirt, no glow); a missing normal file leaves it flat.

## 1. The hull: bump the package

1. Check whether upstream has a release that knows the new type: `npm view @eveshipfit/hologram versions`
   and its repository, `github.com/EVEShipFit/hologram`. The package is built from the same client files, so
   it lags a patch by however long its maintainer takes.
2. `npm install @eveshipfit/hologram@<version>` (it is a devDependency; the build copies its
   `dist/hologram/` to `/hologram/`).
3. Open the ship in the ring on the dev site. If it is the hologram, the hull layer is done.

If upstream is slow, the ring keeps CCP's static render for that ship, which is acceptable. Building our own
hull is not worth it: the data shows the package's meshes are already at full detail for most hulls, and only
the capital and structure hulls above 40,000 triangles are reduced.

## 2. The skin: rebuild and upload

Needs: Node 24, `uv` (Python tooling: `~/.local/bin/uv`), about 1 GB of disk for the client files, and a
logged-in wrangler (`npx wrangler@4 whoami` should print your email; if not, `npx wrangler@4 login`).

**Once, per machine** - a checkout of the hologram repo, whose `pipeline/` readers the build imports:

```sh
git clone https://github.com/EVEShipFit/hologram ~/dev/hologram
cd ~/dev/hologram && npm ci
node pipeline/main.ts download
```

`download` fetches the newest SDE into `sde/` and the client's resource index into `cache/`. The client
files themselves are fetched on demand into `cache/` as the build asks for them. **Do this again when a new
game build has shipped** so the SDE and index are the new build's; the build reads whatever is in `sde/`.

**Each time:**

1. From this repo, `git pull` the hologram checkout first if its readers changed, then build every hull:

   ```sh
   node scripts/hologram-skins/build.mjs --hologram ~/dev/hologram --out .cache/hologram-skins
   ```

   About 20 minutes of converting textures, plus the recess shading: 0.15 to 0.25 ms a vertex (a Hulk
   3 s, a Nyx 4 s, the largest hull `uw_mm01` 28 s). The 360 hulls hold 4.85 million triangles and 1.0 to 1.6
   vertices a triangle, so expect it to add about 20 minutes; not yet timed over a full build. `.cache/` is gitignored.

2. Read the problem lines it prints at the end:
   - `<hull>: an area pair shares a normal map and differs in albedo`: two areas of the hull share a normal
     map but have different albedos, so one texture set is picked for both. Look at that ship; fix by hand
     only if it is wrong.
   - `<hull>: a part has no albedo, so it stays unskinned`: that part stays hologram.
   - `<hull>: the skin lists N parts, the hull has M`: the skin's part list does not match the packaged hull, so
     `loadSkin` rejects it and the ring stays the hologram. The build lists the parts the packer keeps (it drops
     a part with no triangles, such as the carriers' empty booster area); none today.
   - `<hull>: its areas could not be read` or `faction <name>: no area of type <n>`: that hull's glass, sails or
     reactor take the hull's paint.
   - `<hull>: its turning parts stay still (...)`: a vertex sits on two bones, or the hull has more than 16
     turning bones (`MAX_SPINS`, in `scripts/lib/hologramSpins.mjs` and `src/features/fittings/ring/hologram/pose.ts`).
     `its turning parts could not be read`: CCP used a curve format the build does not decode; add it to
     `decodeCurve` in `scripts/lib/hologramSpins.mjs` with a test.
   - `<hull>: its plane sets could not be read` or `<hull>: N plane sets/items could not be read`: the reader
     met a member it does not know and left those sets or planes out. Add the member to `members` in
     `blackLights.mjs`.
   - `plane texture <path>: ...`, `<hull>: a plane set lacks a texture, so it is not drawn` or
     `<hull>: N plane sets name no texture, so are not drawn`: those forcefields or floodlight pools are missing.
     A new texture format fails in `convert.py`.
   - `<hull>__<faction>: the faction has no colours, so its planes are black`: fix the colour reader, as for
     `faction <name>: no colours` below.
   - `effects not drawn on N hulls (<three of them>): <reason>`: expected, about twenty lines, and never one of
     the four SoCT hulls. The build draws a child effect only when it can read the whole file and settle it at
     rest; the reason names the class, member, shader or controller that stopped it. To draw one more kind, add
     its class to `EFFECT_CLASSES` in `scripts/lib/hologramEffectFile.mjs` and its drawing to `effectDraws` in
     `scripts/lib/hologramEffects.mjs`, with tests and the shader's own maths; never a look made up for it.
   - `effects drawn without <part> on N hulls (<three of them>)`: the hulls are drawn, less that part. Expected
     today for the four SoCT hulls: `their flicker, held at its middle value`. Any other part on one of them
     is a regression. `the light they cast on the hull` prints only for a hull named in
     `POINT_LIGHTS_OFF` (today the Sarathiel, Apostle and Dagon, Lif, Hel, Nyx and Vendetta) or one whose
     point lights could not be read; every other hull's child-file lights arrive under `pointLights` instead.
   - `point lights are switched off for <names>, which no ship flies: check the name` (or `glow decals are
...`): a name in `POINT_LIGHTS_OFF` or `GLOW_DECALS_OFF` is not a hull of the game's data, so it switches
     nothing off. A hull that is merely outside an `--only` build does not print it.
   - `glow decals left out on N hulls (<three of them>): <reason>`: the faintest decals past the limits below,
     or decals in a mirrored box.
   - `effects drawn in part on N hulls (<three of them>): <reason>`: one of a drawn hull's child files was
     refused whole, for that reason. None today.
   - `smart lights drawn without <part> on N hulls (<three of them>)`: the hulls' smart light sets are drawn,
     less that part. Expected today: `the light they cast on the hull` (every hull with a set: the sets' spot
     and point lamps are not cast) and `the lights on a bone` (about forty hulls). Other parts name a kind of
     light or modifier `restSmartLights` in `scripts/lib/hologramSmartLights.mjs` refuses; draw it there, with
     a test, from what the game does with it.
   - `smart lights drawn without N flares wider than 0.75 of the hull on M hulls (<three of them>)`: the halo
     flares that would haze the whole ship are left out (`WIDEST_FLARE`). Expected: 121 on 32 hulls.
   - `smart lights not drawn on N hulls (<three of them>): <reason>`: a hull's light set file could not be
     opened or read, a child set could not be read, or `the faction <name> has no colours`. Expected today for
     the two Triglavian frigate hulls only, whose shared file is not in the resource index.
   - `<hull>: N light beams are left out, past the 4096 vertices a hull may carry`: the hull's effect sets and
     its beams share one buffer; the shortest beams go first. None today.
   - `<hull>: N smart lights past the most a hull may carry`: a hull carries 96 flares and 24 beams; the largest are
     kept. Expected for the carriers and a few Upwell hulls.
   - `<hull>: N light beams lack a mesh or a texture, so are not drawn`: as for an effect layer below.
   - `<hull>: its effects could not be read (...)`: the hull's list of child sets failed; its effects are left
     out and the rest of the hull is built.
   - `<hull>: an effect set of N vertices is left out, past the 4096 a hull may carry`: the client indexes a
     hull's effect meshes with 16 bits and `skins.json` carries them, so the build caps them. The largest hull
     today carries 172 (the Gnosis).
   - `effect mesh <path>: ...`, `effect texture <path>: ...` or
     `<hull>: N effect layers lack a mesh or a texture, so are not drawn`: part of an effect is missing. A
     texture `convert.py` cannot decode prints `effect texture <name>: ...` on stderr during the build (a plane
     texture prints `plane <name>: ...`), then `effect texture <path>: it could not be converted` in the list.
   - `faction <name>: no colours` / `no materials`, or `material <name>: ... drawn as plain grey`: CCP changed
     the layout of a faction or material file. Fix the reader (`parseFactionAreas`, `parseColor`,
     `parseMaterial` in `scripts/lib/hologramSkins.mjs`) with a test; never add a colour by hand.
3. Look at the new ship. The quickest way is to serve `.cache/hologram-skins` locally, or upload (below) and open
   the ship on a page of an allowed origin. Compare with the game's fitting window, whose scene the ring's light follows (Show Info is lit differently
   and brighter): overall tone, the paint colours, and whether the glow lights are present.
4. Upload:

   ```sh
   node scripts/hologram-skins/upload.mjs --dry-run   # counts, writes nothing
   node scripts/hologram-skins/upload.mjs
   ```

   It writes `hologram-skins/v2/sets/<name>.<hash>.webp`, `decals/`, `planes/`, `effects/` and `occlusion/` the same way (immutable) and then `hologram-skins/v2/skins.json`
   (cached five minutes) to `neocom-snapshots`, through the logged-in wrangler session. Sets are content-hashed,
   so re-uploading unchanged ones is harmless, and a retextured set gets a new name. Old sets stay in the
   bucket and cost almost nothing; the lifecycle rules only purge `contract-offers/` and `courier-contracts/`.

5. Open a ship in the ring on `dev.neocomdesk.com`. The service worker caches `sets/`, `decals/`, `planes/`, `effects/` and `occlusion/` cache-first by name and
   `skins.json` is always fetched, so a reload shows the new index.

### Never upload a partial build

`--only <hulls>` is for trying one or two hulls. It writes a `skins.json` with just those, and uploading it
would drop every other ship's skin. Always upload the output of a full build.

## Checks worth doing after any rebuild

- `skins.json` has the new type under `types` and its hull under `hulls`, and `engines` and `lights` entries for the hull (a hull with spotlights also has a `cones` entry, a hull without has none: position, length, width, intensity and a 0-2 index into the faction's `spotlight` colours) (empty is fine for a hull without boosters or lights; a hull that was never in them shows no flames or lights) (the array length must equal the
  hull's part count, or the client ignores the skin).
- Every hull has an `occlusion` entry whose `vertices` equals the hull's vertex count in the hologram package,
  and its file is in `occlusion/`. A `its recesses could not be shaded` line in the build's problems means that
  hull has none. In the ring a trench or bay is darker than the plating around it, and no strut, dome or
  panel in the open is black.
- A hull with hangars or drone bays (a Nyx, a Chimera, a Dominix) has a `planes` entry and each of its factions a
  `planeTints.<hull>__<faction>` entry with one colour per tint; the files it names are in `planes/`. In the ring
  the hangar openings glow in the faction's forcefield colour and the texture drifts. A hull whose only plane
  sets are SKIN or event ones (the Orca) has neither entry, which is right.
- `effects.hulls` lists the Apotheosis, Gnosis, Praxis and Sunesis hulls (`soctf1_t1`, `soctbc1_t1`, `soctb1_t1`,
  `soctde1_t1`) and `effects.groups.soctbase` is `["primary", "soctbase_fx"]`; the files the layers name are in
  `effects/`. In the ring a pale blue sheet fills the ship's ring, its texture drifting, and thin arcs join the
  pylons.
- `pointLights` has an entry for about 121 hulls, per faction, among them the six mining barges and exhumers
  and the Praxis, Gnosis and Sunesis; the Apotheosis gets none, as its lights are steered by a controller
  variable. Each entry is seven numbers a light (place and radius in the hull's normalised space, then the
  colour as the game's shader gets it), brightest first, at most 16 lights, none under a level of 1. In the
  ring the trench around a Hulk's generator domes is lit pale blue and a Covetor's orange. Every hull is
  built unless it is named in `POINT_LIGHTS_OFF` in `scripts/hologram-skins/build.mjs`, which holds five
  capital hulls whose long-reach lights flood their plating (`angdn1_t1`, `afaux1_t1`, `mfaux1_t1`, `mca1_t1`,
  `gca1_t1`); the falloff and the
  one tuned gain are in `docs/context/decisions/20261211-124108-the-ring-ship-is-lit-by-its-own.md`, the cap,
  the floor and the ceiling in
  `docs/context/decisions/20261211-180650-point-lights-and-glow-decals-are-built-for.md`. Expected build lines:
  `point lights left out on N hulls (<three of them>): <reason>` for parts of a child file that are not read,
  for the dimmest lights past the cap (11 hulls), for lights `too faint to show` (17 hulls), and for lights
  the ship's state steers.
- One ship from each faction family still looks right against the in-game render. The colours are CCP's own:
  the four materials of the faction's area for that part of the hull (`Primary`, or glass, sails, reactor and so on where `areas` lists them) (diffuse, fresnel, dust, gloss), picked per pixel by the
  MaterialMap, times the AlbedoMap. A ship that looks wrong is a reader or shader bug, not a value to tune.
- The materials are read from `res:/dx9/model/spaceobjectfactory/materials/<name>.black`; a layout change in
  those files shows up as `unexpected layout` lines for every material.

- The build's last summary line counts the hulls with turning parts, those whose parts move another way and
  stay still, and the turning bones held still because a drawn spotlight or an engine glow is attached to them.
  The last is expected, not a problem. `skins.json` lists the first under `spins`: per hull, `bones` (pivot,
  axis, radians a second), `vertices` (bone and count pairs over the hull's vertices), and `lights` where a
  light rides a turning part (bone and count pairs over the hull's `lights`). The client ignores an entry whose
  counts do not add up to the hull and the lights it has, so a package ahead of or behind the skins shows a
  still ship. Open a Rifter or a Stabber and watch the rotors turn.
- Problem lines about turning parts, each leaving that hull still and nothing else changed:
  `its turning parts stay still (its vertices name bones its skeleton does not have)`,
  `(N shown vertices are not in its mesh)`, `(N vertices sit on two bones)`,
  `(N turning bones, more than 16)`; `its controller <path> is not among the client's files`; and
  `its turning parts could not be read (...)` for a file the reader cannot follow (an animation curve format it
  does not know, a curve with no data, a bone listed before the bone that carries it, an array longer than its
  file, an unknown compression or member kind, a read past the end of the file). The reader is
  `scripts/hologram-skins/gr2.mjs`; a new curve format goes in `scripts/lib/hologramSpins.mjs`.
- The same summary line counts the hulls with an idle pose or keyed parts and how many of those move:
  `N hulls with turning parts, M hulls with an idle pose or keyed parts (K of them moving), X more whose parts move another way and stay still, H turning bones held still for what is attached to them`.
  `skins.json` lists the M under `moves`: per hull, `unit`, `bones` (pivot, loop seconds, samples per loop, the
  number of turn keys, then the turn keys and the shift keys), `vertices` and `lights` as for `spins`, and
  `carries` where a part turns on past the end of its loop: five numbers a part, its bone, the line it turns
  about and the radians it turns per loop, which the client adds once for every loop gone by. A hull
  that only has an idle pose gets an entry too. The layout and tolerances are in
  `docs/context/decisions/20261211-104816-the-ring-ship-draws-the-idle-pose-and.md`. A client that reads
  `moves` prefers it to the hull's `spins` entry; an older client ignores it, and `spins` is kept for those
  clients only. Open a Hulk: the three domes stand raised on the spine, the rotators under them turn and the
  eight pistons slide.
- `<hull>: its idle pose and moving parts stay as bound (...)` leaves that hull as it was (its `spins` entry,
  if any, still turns): `(<bone> follows loops of two lengths)`,
  `(<bone> is not bound where its skeleton puts it)` for a bone with no bind matrix or one that does not undo
  its bind pose, `(N shown vertices are not in its mesh)`, `(N vertices sit on two bones)` for vertices no
  triangle settles,
  `(N moving bones, more than 48)` (`MAX_MOVES` in `scripts/lib/hologramMoves.mjs`, `MAX_BONES` in
  `src/features/fittings/ring/hologram/pose.ts`; raise both together and count the vertex shaders' uniforms
  against WebGL 2's 256), `(N keys, more than 2048)` (`MAX_KEYS`, a cap on the index's size only, reached after
  the fit was tried at each of `LOOSER`) and `(they could not be read: ...)` for a fault in the reading itself,
  which includes `the bone X is stretched unevenly`. Watch the size of `skins.json` after a client build that
  adds animated hulls: `moves` is 93 KB gzipped, 44 KB of it five structures and the Leviathan.
- `<hull>: <bones> ends its loop away from where it starts` is a note, not a fault: the hull has its entry and
  the part snaps back once a loop, as CCP's loop does. Fourteen hulls print it today. A part that turns on
  about one line is not named: it is listed in the entry's `carries` and the client carries the turn
  into the next loop (open a Vargur and watch the dish for six seconds). An older client ignores `carries`.
- More notes that leave the entry in place: `<bones> changes size, and is shown at the size it is bound at`
  (the 'Draccous' Fortizar's cargo boxes), `N vertices two parts share follow one of them`,
  `its keys are fitted N times looser, to stay under 2048`, and
  `<bones> held at the idle pose for the spotlight or engine it carries`. The record is
  `docs/context/decisions/20261211-211245-the-ring-ship-carries-a-turn-past-its.md`.

## When CCP changes the texture format

`scripts/hologram-skins/convert.py` decodes BC1, BC3, BC4, BC5 and BC7 with `texture2ddecoder` (and a PNG, which a few decals are), and writes two
WebPs per set at the albedo's own size, up to 2048 px: `<set>.<hash>.webp` (the AlbedoMap in colour, the MaterialMap in alpha) and `<set>.<hash>.s.webp` (RoughnessMap, PaintMaskMap, DirtMap and GlowMap in the four channels, lossless, listed under `surfaces`),
and writes the client's NormalMap beside it as `<set>.<hash>.n.webp` (BC5, x and y, lossless, with the bevels softened by `BEVEL_BLUR` and `BEVEL_GAIN`). A new compression format
fails loudly in that script, except for a normal map in another format, which would read wrong rather than fail.
The build lists them in `normals` and `surfaces` (set name to file); each of those files is hashed on its own bytes, so its hash is not the set's. A one-channel map is read from the red channel. The upload skips files already on R2, which is safe
because names carry a content hash.

A decal's colour is its albedo and its reflectance is its fresnel map, the logo's own or else the decal's `DecalFresnelMap`; a decal with neither reflects like paint (`PLAIN_FRESNEL`).

Decals are a second kind of file: `decals/<hull>__<faction>.<hash>.webp`, one atlas per hull and faction (each cell 512 by 256 px: colour plus mask on the left, fresnel on the right),
listed under `decals` in `skins.json` with each decal's box transform. The faction's logos (`primary_logo` and the other `usage` 6 decals) take their textures from the faction file's
`logoSet`, picked by the decal's `logoType`, which is why an atlas is per faction. A decal whose placement the reader
cannot parse is left out; the build lists a hull whose decal textures cannot be read as a problem.
Glow decals (`usage` 4 cylindrical and 5 flat: the barges' dashed dome rings and drone bay light bar, 1,705 at rest across 364 hull files) are built for
every hull not named in `GLOW_DECALS_OFF` (`scripts/hologram-skins/build.mjs`), about 175 hulls. They are not in `decals`:
`glows.<hull>` lists sets of two plane textures (the `DecalTransparencyMap`, then the `DecalGlowMap`, both in `planes/`) with 20 numbers a decal (the box
transform, 1 for cylindrical, the mask's repeats, scroll x and y, turn, offset x and y, tint slot), and `glowTints.<hull>__<faction>` gives each slot's light
(the faction colour named by `glowColorType`, times `DecalIntensityData`, squared for a flat decal). Sets with a `visibilityGroup` and decals in a mirrored box (a negative `scaling`) are left out. A hull
keeps at most 4 pairs of textures (each is one more draw of the hull a frame) and 16 decals: taken strongest first by lit area times intensity, a decal is kept
while there is room for it and for its pair. The limit of 4 pairs is the build's alone (`MAX_GLOW_PAIRS` in `scripts/lib/hologramGlows.mjs`); the client draws
every set an entry lists and has no such number. Seven hulls lose decals to the limits today. The build lists both as problems. The client adds them as light over the hull (`glowLayer.ts`). See
`docs/context/decisions/20261211-171835-glow-decals-draw-at-rest-on-the-six.md` and
`docs/context/decisions/20261211-180650-point-lights-and-glow-decals-are-built-for.md`.

Plane textures are a third kind of file: `planes/<name>-<path hash>.<content hash>.webp`, one per client texture
whatever hulls use it (about 35), in colour, lossless, at the texture's own size. A set in `planes` names three of
them (the two layers and the mask).

Effect textures are a fourth, converted the same way into `effects/` (12 today). `effects.hulls.<hull>` is a list
of child files, each with the `group` that shows it, its `meshes` (position, normal and texture coordinate per
vertex, in the hull's own normalised space), its `layers` (a range of a mesh, a 3×4 `frame`, the shader's
colour, edge factors, texture transforms and scrolls, and two or three texture names) and its `flares` (place,
size and light). `effects.groups.<faction>` lists the groups that faction shows.

Recess shading is a fifth: `occlusion/<hull>.<hash>.webp`, one per hull (5 to 25 KB), lossless grey, 256 wide,
one pixel a vertex in the hull's own vertex order (row by row, padded with white). A pixel is how much of the
sky above that vertex the rest of the hull leaves open (white is all of it), measured with the hull's parts
held where the ring first shows them. `occlusion.<hull>` is `{ file, vertices }`. The game has no such
texture; it darkens recesses on screen each frame, and this stands in for that. See
`docs/context/decisions/20261211-171444-the-ring-shades-the-ships-recesses-from-a.md`.

`smartLights.<hull>.<faction>` is one effect set without a group, `{ meshes, layers, flares }`: the hull's smart
light sets as they stand on a ship at rest (109 hulls). A layer is a light beam that turns about its own axis to
the eye; a flare is 16 numbers, the 8 of an effect flare, then the lamp's direction, the reach of its fade with
the viewing angle (positive: brightest seen from in front; 0: no fade), and the colour it turns to and how far.
The reach and the blend are between 0 and 1. A hull carries at most 96 flares and 24 beams, and its beams'
vertices count against the 4,096 its effects may carry. The textures are in `effects/`. A client from before the key
ignores it. See `docs/context/decisions/20261211-205921-the-ring-ship-draws-the-hulls-smart-light.md`.

`pointLights.<hull>.<faction>` is a flat list, seven numbers a light: x, y, z and radius in the hull's normalised
space (`(v − centre) / size`), then red, green and blue in linear light, already multiplied by brightness and
radius as the game does, brightest first. The client reads the first 16 and ignores an entry that is not a list of whole lights, and any light with a
radius of zero or a colour that is negative or all zero.
