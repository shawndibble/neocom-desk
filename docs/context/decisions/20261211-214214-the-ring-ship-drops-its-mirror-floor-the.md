# Scope decisions — The ring ship drops its mirror floor; the trench is lit by its point lights (issue #7314)

_Recorded 2026-12-11 · issue #7314._

- **The hull's mirror term loses its floor of 0.06; the ambient gain of 5 stays.** The skin shader now
  reflects the sky as the game's paint shader does, with nothing added. This supersedes one of the five
  departures in `20261210-171719-the-ring-ship-is-lit-by-the-games.md` ("a mirror adds a floor of 0.06 to the
  sky it shows"). The other four (shadow keeps 55%, wrap 0.4, ambient counted five times, blurred shadow
  edge) are unchanged, and so are the sun and the film curve.
- **What the game uses, from its own files.** `res:/dx9/scene/fitting/fitting.black` (build 3798390) gives a
  sun of 2, 2, 2, an `ambientColor` of 0.304, 0.459, 0.453 with alpha 1, and the blurred cube as its diffuse
  environment. In the paint shader (quadV5, as ported in github.com/cppctamber/ccpwgl2) the ambient is the
  object's SH lighting plus `(blurred cube + 0.12) × AmbientColor.a`, and both reflection terms are scaled by
  the same `AmbientColor.a`; `AmbientColor.rgb` is never read. `EveSpaceScene::PopulatePerFramePSData`
  (github.com/carbonengine/trinity) fills that alpha with the scene's reflection intensity (`EveSpaceScene.h`:
  `float ReflectionIntensity` directly follows `Vector3 AmbientColor` in the pixel shader's scene data, though
  the shader header calls it nebula intensity). The fitting scene does not set it, so it takes the client
  setting `eveSpaceSceneDefaultReflectionIntensity`, 1 by default; a player's client could differ. The SH lighting is secondary light from planets and the like
  (`Tr2ShLightingManager`), none in the fitting scene. So the game's level is ambient gain 1 and no mirror
  floor; the ring was at 5 and 0.06.
- **The issue's premise does not hold for the Hulk: in the ring, its trench and domes are lit mostly by the
  point lights, not the ambient.** Measured by turning terms off one at a time (Hulk, the recording's angle,
  1400 px, means of 255): point lights carry about 67 of the domes' 106 (88 with sun, ambient and sky
  reflection all off; 38.8 with the point lights off), and the trench falls from 86.7 to 45.6 without them.
  Putting ambient and reflection at the game's own level (gain 1, no floor) moves the trench only from 86.7 to
  82.0. The game frame shows dark domes over a bright blue floor (34 over 103) and the ring bright domes over a
  dim floor (104 over 38), but the owner's ship wears a SKIN (black hull, white trim, dark dome straps) where
  the ring draws ORE gold and red with pale domes, so part of that gap is paint, not light. What the ring's
  own numbers show is that no ambient level can close it; the point-light term of
  `20261211-124108-the-ring-ship-is-lit-by-its-own.md` (its gain, its matte treatment of reflectance, no
  shadowing) is the larger lever, and is left to that work.
- **The forcefield sheet is too bright by itself, and is not shaded.** On a black wall (hull light off) the
  Stratios bay with its planes reads 93.7 against the game's 76. The game draws the planes with the
  `planeglow` effect, unlit and added; its screen-space occlusion multiplies only the hull's lit sum. Shading
  the sheet by occlusion or ambient would add behaviour the game does not have and would not reach the 93.7.
- **Why the floor and not the gain.** Of everything the ambient and reflection level can do, removing the floor
  does most: bay wall 33.5 to 24.3 (22.6 with the ring at the game's full level), dark plating 30.8 to 27.9.
  The gain from 5 to 1 then moves each crop by under 3 points (trench 84.6 to 82.0, wall 24.3 to 22.6) and
  darkens the fleet by a further 3 to 7 percent, and the five-times ambient was the look chosen with Shawn in #7303. The game's full level was
  tried and rejected: 7 to 15 percent darker fleet for a 4.7-point trench move.
- **Numbers, before | after | game** (headless Chromium on SwiftShader; means of Rec. 709 luma of 255;
  game is the owner's in-space Hulk frame `f1` and the Stratios Show Info frames of 2026-12-10):
  - Hulk trench at the recording's angle: 86.7 | 84.6 | 49.2; saturation of its brightest tenth 0.15 | 0.15 |
    0.36; hue 195 | 195 | 197.
  - The same trench from the earlier view (the crop of `20261211-171444`): 73.9 | 72.1 | 49.2. Its 70 there
    was measured before the glow decals reached develop.
  - Domes: 106.0 | 104.2 | 34.0. Trench floor: 41.7 | 37.9 | 103.4.
  - Dark plating: 30.8 | 27.9 | 4.3. Not comparable: the recording is a space scene with its own sun and a
    dark nebula, the owner's ship wears a SKIN, and its patch is turned from the sun.
  - Stratios bay, planes off: 33.5 | 24.3 | near black (inferred, not measured in the game).
  - Stratios bay, planes on: 100.4 | 97.5 | 76, still 28 percent over.
- **Fleet, mean hull luminance, before to after:** Condor -6.8%, Osprey -4.1%, Megathron -8.9%, Archon -4.1%,
  Avatar -5.3%, Fortizar -2.2%, Leshak -10.9%, Machariel -7.2%, Rifter -8.1%, Dominix -8.6%, Apocalypse
  -6.8%, Hulk -4.6%; Astero -0.5%, Hawk -3.3% (brighter half -0.1% and -1.2%). The loss sits on flat dark
  plates that showed the floor as a grey sheen. Every hull was looked at: none turns muddy or unreadable, and
  each keeps its paint colour; the Leshak and Megathron are the darkest and keep their brown and green.
- **With the point lights' soft ceiling of issue #7319 merged in a scratch copy:** the trench 84.4, domes 104.1,
  Avatar 88.5, Archon 70.6, Nyx 42.5. The ceiling hardly engages: with it off the same views differ only in a
  few clipped pixels (Archon 0.06% white, Nyx 0.08%, against 0.00% and 0.02% with it). Raising its knee and
  peak to 0.7 and 1.0 gives the same clip counts after this change; lowering them to 0.35 and 0.5 takes the
  domes only to 103. No change to the ceiling is needed for this record, and no ceiling setting closes the
  dome gap. Separately, that branch lifts the Hulk's dark-plating crop from 30.8 to 41.5 (39.2 with this
  change) with the ceiling not engaged: that comes from its lights' gain and reach, not the ceiling.
- **Not verified.** Everything is SwiftShader; nothing was seen on a real GPU or phone. The sheet was measured
  at one scroll state (the harness rendered the same frame for four times). No skin rebuild is needed.
