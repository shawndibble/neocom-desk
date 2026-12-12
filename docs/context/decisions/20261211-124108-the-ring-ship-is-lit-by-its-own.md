# Scope decisions — The ring ship is lit by its own point lights (issue #7319)

_Recorded 2026-12-11 · issue #7319._

- **The ring's hull shader takes the point lights CCP puts on a hull, as they stand while the ship is at rest.**
  Two sources, both real lights in the game. A child effect file's `Tr2PointLight`s (the mining barges' trench
  lights live in `oreba*_fx`), and the lights of a hull's SOF `hazeSets` (`EveSOF::SetupHazeSets` adds each
  `EveSOFDataPointLightAttachment` as a light when the hull is `sof6`). The build writes them under the additive
  `pointLights` key of `skins.json`; every other key and every asset file is byte for byte what it was. A hull
  without the key, a skin built before it, or an entry the client cannot read draws exactly as before
  (measured: the Dominix renders to the same PNG bytes with and without this change).
- **Ten hulls today, by a list.** `POINT_LIT_HULLS` in `scripts/hologram-skins/build.mjs`: the Procurer
  (`oreba1_t1`), Skiff (`oreba1_t2`), Retriever (`oreba2_t1`), Mackinaw (`oreba2_t2`), Covetor (`oreba3_t1`)
  and Hulk (`oreba3_t2`), and the four SoCT hulls whose effects are drawn: Praxis (`soctb1_t1`), Gnosis
  (`soctbc1_t1`), Sunesis (`soctde1_t1`) and Apotheosis (`soctf1_t1`). Nine of them get lights (5 to 7 each,
  3.3 KB of `skins.json` in all); the Apotheosis gets none because its lights are steered by a controller
  variable, which the build does not settle. Widening is adding names to the list; a listed name the build
  does not hold prints `point lights left out on N hulls (…): the hull is not in this build`.
- **A light's colour is baked to what the game hands its shader.** `colour × brightness × radius` for a child
  light (`Tr2PointLight`; a file that sets `scaleBrightness` off is not multiplied by the radius, and no file
  of these ten hulls sets it), times the mean of its noise when it has any
  (`(noise + 1) / 2 × amplitude`, mean `amplitude / 2`); the faction colour for a haze light (`intensity`
  defaults to 1, radius is `outerScaleMultiplier`, default 2, times the item's largest scale). Bindings the
  rest state plays are applied: the barges' trench lights take a faction colour through
  `EveChildInheritProperties`, the faction's `Hull` colour on the Tech 1 hulls (orange) and `Reactor` on the
  exhumers (blue), scaled 1 or 0.25 by the file. A curve that moves inside the played range is held at its
  mean over the range (64 samples, colour and radius averaged together), so the corner lights' pulse stands
  still. Nothing flickers; reduced motion, compact and phone draw the same.
- **At most 8 lights a hull, brightest first.** Lights at one place are joined (the Covetor shows two haze sets
  at the same spots). They are ranked by their brightest channel and the first 8 kept; a run of equally bright
  lights that the cap would cut is dropped whole, so a mirrored pair never loses one side. The one exception
  keeps a hull from going dark: when the brightest run alone passes the cap, its first 8 in file order are
  kept. The cap is one number on both sides (`POINT_LIGHT_CAP` in the build, `MAX_POINT_LIGHTS` in the client,
  pinned equal by a test). The build says
  so (`point lights left out on N hulls (…): the dimmest, past the 8 a hull may carry`). The shader's loop is a
  fixed 8, set once per skin, with no new render target and no per-frame work.
- **The falloff and the gain are ours, and tuned.** The game cuts a light off at its radius
  (`DynamicLighting.fxh`), but the curve inside it (`GetBoundedAttenuation`) is not in any public source. The
  ring uses `(1 − x²)² / (1 + 8x²)` with `x = distance / radius`: smooth to zero at the radius, steep near the
  light. The light is `colour × falloff × N·L × (diffuse + reflectance) / π × 0.2`, added in linear light
  before the film curve. Treating the reflectance as a matte term is a choice: these hulls are metal, whose
  colour is all reflection, and a mirror highlight from a light a few metres off read as white sparks. The
  one gain, `POINT_GAIN = 0.2`, was set against the owner's recording of a Hulk at rest: on a crop of the
  trench, the brightest tenth of the pixels reads 172, 203, 213 (hue 195°) in the ring against 128, 191, 219
  (hue 198°) in the recording, with no pixel clipped to white. It is paler than the game (saturation 0.19
  against 0.42): the ring's studio sky still reflects in the trench, and the film curve pulls bright colours
  toward white. Renders were headless Chromium on SwiftShader.
- **The level is in the game's metres and is not divided by the hull's size, on purpose.** A light's place and
  radius are stored in the hull's normalised space, but the shader only ever uses `x = distance / radius`, in
  which the hull's size cancels. The level (`colour × brightness × radius`) is the game's own number, with the
  radius in metres as CCP multiplies it; it says how bright that light is, not how big the hull is, so the
  same light on a larger hull must not come out dimmer. One gain therefore serves every hull: it converts
  CCP's light units to the ring's exposure. What stays unknown is whether CCP's hidden falloff also depends on
  metres beyond `x`. Checked by eye: the Skiff's single trench light (level 256, radius 64 m) reads as a faint
  blue wash beside the Hulk's three (level 1344, radius 42 m), in keeping with the numbers.
- **Lights stand in the hull's rest space; the hull's fragments are posed.** A light does not follow a part
  that moves in the idle pose. Lights on a bone or under a transform modifier are left out, so what remains is
  fixed to the hull's frame; a moving part that swings through a fixed light's reach is lit as if it stood in
  its bind place. Accepted, and not checked by the build.
- **Left out, each with a build line.** Every light of a file with a curve set or a binding the build could
  not read, and a light a binding with no source writes to (either could drive the light, so it is not baked
  as if steady). Lights in a part of a child file the build does not read (particle
  systems and the like are stepped over by a lenient reader, `parseEffectParts`, and whatever they hold is
  reported, not guessed); spot lights; lights on a bone or under a transform modifier; a light steered by a
  controller variable; a haze light with a saturation other than 1 (`Saturate()` is not public). Dark lights
  and lights of no radius are dropped silently.
- **Assumed, not verified.** That a haze light's brightness is scaled by its radius like a child light's. That
  the lenient reader's test for "an object starts here" (a plausible class name within the enclosing object)
  never mistakes data for an object. No light is shadowed, so a light shines through a hull wall within its radius. The
  inner radius and the fade by size on screen are ignored. The SoCT hulls' lights are faint warp-effect lights
  at rest; the Praxis changes by at most 80 of 255 over a small patch, which the eye does not find.
- **Paler than the game, and why.** The trench's hue matches the recording (195° against 198°) but its
  saturation does not (0.19 against 0.42): the studio sky's reflection and the film curve wash it out. That is
  the ring's lighting and tone, which issue #7314 is about, not something this gain can fix.
- **What lights the Hulk's side panels and the blue strip inside: unknown.** Candidates are the glow decals
  in the hull's `primary` decal set, which the ring does not draw (`GlowRotation_*`, six scrolling rings in
  the `Reactor` colour around the domes, and `Dronebay_Airlock` in the `Hull` colour), and the SKIN the owner's
  ship wears in the recording. Nothing was built for it.
- **The effects' own line changed.** `effects drawn without the light they cast on the hull` no longer prints
  for a hull in `POINT_LIT_HULLS`, whose child-file lights now come by this path or are named in a
  `point lights left out` line.
