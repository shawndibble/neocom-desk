# Scope decisions — The ring ship draws the SoCT hulls' energy effects (issue #7294)

_Recorded 2026-12-11 · issue #7294._

- **The ring draws a hull's child effects from CCP's own files, as they stand while the ship is at rest.** A
  hull's `childSets` name effect files (`.red`, read as `.black`); a set is on when its `visibilityGroup` is in
  the faction's `visibilityGroupSet` (`EveSOF::SetupEffectChildren`). The build reads the file whole and
  strictly (`scripts/lib/hologramEffectFile.mjs`: an unknown class or member, or an object that does not end
  where it says, refuses the file), settles it into its rest state (`scripts/lib/hologramEffects.mjs`) and
  writes what is left under the additive `effects` key of `skins.json`. A client without the key, or a skin
  built before it, draws as before.
- **Covered today: four hulls, all Society of Conscious Thought.** Apotheosis (`soctf1_t1`), Gnosis
  (`soctbc1_t1`), Praxis (`soctb1_t1`) and Sunesis (`soctde1_t1`): the energy sheet inside the ring (three
  additive layers on the hull's own `*_fxgeo.gr2`), the lightning arcs between the pylons (unit planes that turn
  about their own axis to face the camera) and the small flares at the arcs' ends. 35 layers and 46 flares in
  all, 12 textures (434 KB) in the new `effects/` folder, 46 KB of `skins.json` (9 KB gzipped). Measured by a
  read of all 360 hulls of the live index; no other hull's visible child file is made only of what is drawn.
- **Nothing on the Sisters of EVE hulls or the Orca is drawn, because there is nothing of this kind to draw.**
  The Astero and the Stratios have no always-on child file. The Nestor's and the Orca's only one is a
  `spawnmesh` (an opaque, lit turret-mount mesh under `quadv5.fx`), which is hull paint, not an effect, and is
  left out with a problem line. The Orca's hangar glow is not a child effect at all. The Odysseus's files hold
  an `EveChildSmartLightSet` and an `EveChildEffectPropagator`, which the build does not read.
- **The shader maths is CCP's, taken from the compiled shaders on its public CDN.** `ubershader.sm_hi`,
  `ubershadertwosided.sm_hi` and `flarequad.sm_hi` (`res:/graphics/effect.dx11/managed/space/specialfx/`) were
  disassembled by hand. A layer is `map1 × map2 × mask × DiffuseColor × edge`, where
  `edge = pow(1 − saturate(V·N − shift), power) × multiply` (for a negative multiply,
  `(1 − min(pow, 1)) × −multiply`), each map at `uv × scale + translation + scroll × time + phase`; the two-sided
  shader works the edge out per vertex, draws both faces and clamps its mask. A flare is
  `(1 / (r + 0.001) − 0.999001) × 1.001 × colour × brightness`, faded by `(asin(cos θ) × 2/π)²` off the view axis.
  The scene-fog term both shaders end with is left out (the ring has no fog). The textures and colours are read
  as stored, as the shaders flag them (`isSRGB 0`), and the light is added before the film curve with no gain,
  like the plane sets.
- **The rest state is worked out, never guessed.** The values a file stores are mostly zero: its own
  controller (`ActivationStrength`, default 1) sets the scale of the bindings that the hull's controller then
  plays. The build follows each controller's state machine to the state it settles in with every variable at
  its default (`shipstandard.red` ends in `normal`, which plays `NormalLoop` and `ShipStandard/NormalLoop`),
  applies the curve sets that state plays and the ones that play on load, and bakes the result. A curve that
  changes inside the played range refuses the file, as does a controller driven by anything but a variable
  with a default. That is why the Metamorphosis (`soctf2_t1`, driven by `ShipSpeed()/ShipMaxSpeed()`) is not
  drawn. The only motion kept is the texture scroll the shader does itself.
- **Held still, on purpose.** The flicker of the arcs is a `TriPerlinCurve` with a random phase; it is held at
  its middle value (`offset + scale / 2`), and the build says so (`effects drawn without their flicker, …`). The warp trails are dark and
  flat at rest and are dropped without a word.
- **Left out, each with a build line.** The point lights an effect casts on the hull (the ring's hull shader
  takes no such lights); meshes in any list but `additiveAreas`; any shader but the three above; the shader
  options `UBER_DEPTH_ON`, `VARIATION=PHONG`, `COLOR_TYPE=RAMP` and three diffuse maps; the transform modifiers
  other than the camera-facing one (`EveChildModifierHalo`, `AttachToBone`, `SRT`); a flare turned in its own
  frame; a mesh area flagged `reversed` (no file uses it today, so the flip was never seen and is refused
  rather than guessed). A `Tr2Mesh` or area with `display` off is not drawn, as in the game. One line per
  reason with the count of hulls: `effects not drawn on N hulls` for a hull that draws nothing,
  `effects drawn without <part> on N hulls` for a hull that is drawn less that part. A full build prints about
  twenty lines for the hundreds of hulls whose child files hold particle systems or smart light sets.
- **A hull carries at most 4096 effect vertices.** The client indexes a hull's effect meshes with 16 bits and
  `skins.json` carries them inline, so the build leaves out the set that would pass the cap, with a line. The
  largest single mesh today has 168 vertices (the Gnosis's `soctbc1_fxgeo.gr2`).
- **The scroll is wrapped before it reaches the shader, and stands still when the ring does.** Each layer's
  offset is `(scroll × time) % 1` worked out in double precision per frame, for the effects and for the plane
  sets alike, so the textures do not judder after hours on the page. A clamped mask is not wrapped (it runs
  off its edge for good, as in the game). In the ring's still mode (compact, or reduced motion) the time is
  held at 0, so a drag turns the ship without the textures jumping.
- **Where the file layout came from.** The classes, their members' types and the sizes of the struct rows
  (`options` 16 bytes, `constants` 24, curve `keys` 20) were taken from the text of the public
  `@carbonenginejs/runtime` npm package (0.1.0-alpha.14, read, never run) and checked against CCP's published
  Trinity sources (`EveSOF.cpp`, `EveSOFData.h`, `TriValueBinding.cpp`,
  `EveChildModifierCameraOrientedRotationConstrained.cpp`) and against the files themselves: the strict reader
  parses all four hulls' files to their last byte.
- **Assumed in the rest state.** A controller variable a condition names but the controller does not declare
  is 0. Every `StateTime() > n` has passed. A curve set with no `playOnLoad` plays on load. When a set is
  played over more than one range, only the first is checked and applied. A flare's size is its own scale
  times the mean of its parents' three scales (exact only for uniform scales, which these files use).
- **Assumed, not verified.** That additive batches blend `ONE, ONE` (no public source states it; the plane sets
  rest on the same assumption). That cull mode 2 keeps the faces wound counter-clockwise in the game's
  right-handed space (the arcs, which face the camera by construction, would vanish otherwise, and they show).
  That `ActivationStrength` stays at its default for a ship in space. That a mesh's leftover gr2 animation does
  not move it, since the shader takes no bones. That the two-sided shader's normal matrix equals the world
  matrix, which holds for the uniform scales these files use. There is no reference recording of any of the
  four hulls; the look was checked for sense, not against the game.
- **Two of the issue's checks are not met.** "Five hulls from different factions checked by eye": only four
  hulls qualify, all of one faction, because every other hull's visible child file holds a class the build
  does not draw. "Beside an in-game reference": there is no recording of any of the four, so the captures show
  before and after in the ring only.
- **What a follow-up needs, by how many hulls it unlocks.** Particle systems (`EveChildParticleSystem`, 140
  hulls). Smart light sets (`EveChildSmartLightSet`, 106). Bone-attached children
  (`EveChildModifierAttachToBone`, 30) and effect propagators (`EveChildEffectPropagator`, 29). Opaque child
  meshes (`opaqueAreas`, 25). Point lights with a rotation (10), `EveChildModifierSRT` (7) and
  `Tr2ActionOverlay` (7). Controllers driven by the ship's speed (the Metamorphosis), which need a rest value
  for `ShipSpeed()`. The `UBER_DEPTH_ON` option, which needs the scene depth. The lights an effect casts on
  the hull, and the flicker.
