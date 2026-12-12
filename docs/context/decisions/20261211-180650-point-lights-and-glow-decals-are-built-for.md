# Scope decisions — Point lights and glow decals are built for every hull (issue #7319)

_Recorded 2026-12-11 · issues #7319 and #7321._

- **Both lists are gone; every hull in a build gets its point lights and its glow decals.** `POINT_LIT_HULLS` and
  `GLOW_DECAL_HULLS` in `scripts/hologram-skins/build.mjs` are replaced by two lists of hulls to leave out,
  `POINT_LIGHTS_OFF` and `GLOW_DECALS_OFF`, both empty. Putting a hull name in one drops that hull's key at
  the next build and nothing else. Counted over the 360 hulls with the build's own functions (no full build
  was run): `pointLights` goes from 9 hulls to 126 (160 hull and faction pairs, 790 lights), `glows` from 6
  hulls to 175 (613 decals).
- **At most 16 lights a hull, up from 8.** At 8 the cap cut lights on 31 hulls, and on nine of them it cut more
  than half the light (summed level): the Nyx kept 28%, the Vendetta 17%, the Naglfar Fleet Issue 29%, the
  Fenrir and Nomad 42%, the Naglfar 44%, the Iteron Mark V 42%, the Thunderchild 47%, the two Upwell haulers
  under 21%; the rule that drops a
  run of equal lights whole makes a low cap bite harder than its number. At 16 it cuts on 11 hulls (447
  lights, 251 of them on the two Upwell haulers), and only those two lose more than half: the Squall keeps 16
  of 169 (17%) and the Avalanche 8 of 106 (20%), rows of small equal lights no cap of this size would hold.
  The other nine hulls keep 55% to 100% (Naglfar, Fenrir, Nomad, Hel, Nyx, Wyvern, Aeon, Naglfar Fleet Issue,
  Azariel). The ranking and the equal-run rule are unchanged. The hull fragment shader now
  declares about 122 uniform vectors against WebGL 2's floor of 224 (it was 106). The loop still stops at the
  hull's own count, so only the 36 hull and faction pairs with more than 8 lights run more turns than before;
  a turn for a light out of reach is a subtraction, two dot products and a compare.
- **A light under level 1 is not written.** Level is the brightest channel of colour times brightness times
  radius, after lights at one place are joined. Measured with one white light at a real light's place on the
  Hulk and the Nyx, 900 px renders: the largest change to any pixel is 3 of 255 at level 0.5, 5 to 6 at level
  1 with under 50 pixels moving by more than 3, and 10 at level 2. That floor drops 237 lights on 17 hulls and
  leaves 8 hulls with none (Condor, Crow, Raptor, Whiptail, Ibis and Taipan, Heron, Buzzard, Malice). The build
  prints `too faint to show, under a level of 1`.
- **A glow decal is kept by its lit area times its intensity.** Area is the box's two plane extents for a flat
  decal and the band round its axis for a cylindrical one; intensity is the number the tint already carries
  (squared for a flat decal). A hull draws at most 4 pairs of textures, the pairs whose decals sum highest,
  and within them at most 16 decals; what is kept stays in the file's order. Each pair is one more draw of the
  painted parts every frame, so the worst hull pays 4 (16 hulls), then 3 (16), 2 (45) and 1 (98); the barges
  paid 2 and still do. Seven hulls lose decals, all to the pair limit, 63 in all: Revelation Navy Issue 29 of
  39, Aeon 9 of 16, Coercer Navy Issue 7 of 19, 'Prometheus' Fortizar 6 of 10 (ten signs, ten textures),
  Revenant 4 of 11, Wyvern 4 of 9, 'Draccous' Fortizar 4 of 10. After the pair limit no hull holds more than
  12, so the limit of 16 cuts nothing today. Pairs are not merged into an atlas: the masks repeat, and a cell
  of an atlas cannot.
- **Still left out of the glow decals, as before.** Sets with a `visibilityGroup`, and decals in a mirrored box:
  26 on 12 hulls (Badger, Tayra, Bustard, Manticore, Drake, Nighthawk, Marshal, Python, Pioneer and its
  Consortium Issue, Outrider, Perseverance), each a build line.
- **The point light term has a ceiling so that it cannot turn plating white.** With every hull lit, long-reach
  lights on capital hulls clipped broad faces to white (the Apostle's spine, the Nyx's bridge, the Archon,
  Wyvern, Erebus and Avatar in spots). The summed point light on a pixel is now scaled down, hue kept, once
  its weakest channel passes 0.55, towards a limit of 0.8 (`POINT_KNEE`, `POINT_PEAK` in `shaders.ts`). White
  pixels added by the lights fell to none on all of those but the Nyx (22 of 640,000 in the worst view). A
  coloured light is barely touched because its weakest channel is low: the Hulk moves on at most 209 pixels
  by at most 40 of 255, the Covetor not at all. The two numbers are ours, chosen from those renders.
- **What changed for the ten hulls of the first slice.** The six barges' `glows` and `glowTints` and the three
  lit SoCT hulls' `pointLights` are byte for byte what they were. The six barges' `pointLights` grow, with the
  old entry as the first part of the new one: Procurer and Skiff 7 to 9 lights, Covetor and Hulk 7 to 11,
  Retriever and Mackinaw 5 to 13. The added ones are the haze lights and rear corner lights the cap of 8 cut
  (levels 30 to 83 against the trench's 1,344). On the Hulk that moves 1,200 to 2,000 pixels of an 800 px
  render by at most 67 of 255. Its trench crop was not measured again against the owner's recording. The
  Praxis gains 4 glow decals, which change no pixel by more than 3. In a 44-hull build every other key of
  `skins.json` and all 317 earlier files are identical.
- **A client from before this change reads the new index safely.** It takes the first 8 lights of an entry,
  which are the brightest, though it may split a mirrored pair at the cut, and it has no ceiling, so capital
  hulls can clip to white on it until it updates. It draws the glow decals as the new client does.
- **Size.** Measured on the three keys alone over all 360 hulls: `pointLights` 48.0 KB (11.5 KB gzipped, from
  3.3 KB), `glows` and `glowTints` 116.5 KB (28.9 KB gzipped, from 4.0 KB); about 157 KB more JSON, 38 KB
  gzipped. 201 more textures in `planes/`, 394 KB in all.
- **Not fixed: long-reach lights flood capital plating.** The Sarathiel's upper hull turns copper, the Apostle's
  spine pale grey, two blocks of the Lif and the stern of the Hel pale orange, the Nyx's bridge pale. These
  are lights of level 600 to 5,080 that reach 0.17 to 0.5 of the hull's length. Nothing shadows a point light
  here, and the game's falloff inside the radius is still unknown; a level that grows with the radius in
  metres may be right for a 42 m barge light and too much for a 900 m one. No in-game frame was compared.
  They are left lit; `POINT_LIGHTS_OFF` is where to switch one off.
- **Most hulls with lights are still dark, and why.** 126 hulls get lights; the earlier count of about 292 was of
  hulls whose files hold a light at all. The build still leaves out a light driven by a curve it cannot read
  (87 hulls), a light it cannot read (73), a spot light (76), a light the ship's state steers (45), haze lights
  on a bone (27) or following the engines (24), and lights on a turning part (25). A trial in a scratch script,
  not shipped: reading two more members, `Tr2PointLight.rotation` and `EveChildContainer.alwaysOn`, would light
  29 more hulls (163), and four further members 185; their types were guessed from their size and their
  meaning was not checked, and the class table is being changed by other work.
- **Not verified.** Renders are headless Chromium on SwiftShader, four views of 44 hulls, before and after; no
  phone was timed. The fleet counts come from the build's functions run over every hull without textures or
  meshes. The 'Prometheus' Fortizar's signs did not show in any of the four views. Nothing was compared with
  the game.
