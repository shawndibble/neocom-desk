# Scope decisions — Point lights and glow decals are built for every hull (issue #7319)

_Recorded 2026-12-11 · issues #7319 and #7321._

- **Both lists are gone; every hull in a build gets its point lights and its glow decals, bar five.**
  `POINT_LIT_HULLS` and `GLOW_DECAL_HULLS` in `scripts/hologram-skins/build.mjs` are replaced by two lists of
  hulls to leave out, `POINT_LIGHTS_OFF` (five hulls, below) and `GLOW_DECALS_OFF` (empty). Putting a hull
  name in one drops that hull's key at the next build and nothing else. A name in either list that is no hull
  of the game's data prints a build problem, so a mistyped name cannot leave a hull lit unnoticed; a hull
  outside an `--only` build does not print it. Counted over the 360 hulls with the build's own functions (no
  full build was run): `pointLights` goes from 9 hulls to 121 (153 hull and faction pairs, 702 lights),
  `glows` from 6 hulls to 175 (606 decals).
- **Five capital hulls get no point lights: Sarathiel (`angdn1_t1`), Apostle and Dagon (`afaux1_t1`), Lif
  (`mfaux1_t1`), Hel (`mca1_t1`), Nyx and Vendetta (`gca1_t1`).** Their lights of level 600 to 5,080 reach
  0.17 to 0.5 of the hull's length and flooded the plating in the first renders: the Sarathiel's upper hull
  copper, the Apostle's spine pale grey, two blocks of the Lif and the stern of the Hel pale orange, the Nyx's
  bridge pale. Nothing shadows a point light here, and the game's falloff inside the radius is still unknown;
  a level that grows with the radius in metres may be right for a 42 m barge light and too much for a 900 m
  one. No in-game frame was compared. The ceiling below stops white, not a flood of colour, so they are off
  until the falloff is known. They keep their glow decals. The list is by hull, so the Dagon and the Vendetta
  go with the Apostle and the Nyx.
- **At most 16 lights a hull, up from 8.** At 8 the cap cut lights on 31 hulls, and on nine of them it cut more
  than half the light (summed level): the Nyx kept 28%, the Vendetta 17%, the Naglfar Fleet Issue 29%, the
  Fenrir and Nomad 42%, the Naglfar 44%, the Iteron Mark V 42%, the Thunderchild 47%, the two Upwell haulers
  under 21%; the rule that drops a
  run of equal lights whole makes a low cap bite harder than its number. At 16 it cuts on 11 hulls, two of them (Hel, Nyx) now switched off (447
  lights, 251 of them on the two Upwell haulers), and only those two lose more than half: the Squall keeps 16
  of 169 (17%) and the Avalanche 8 of 106 (20%), rows of small equal lights no cap of this size would hold.
  The other nine hulls keep 55% to 100% (Naglfar, Fenrir, Nomad, Hel, Nyx, Wyvern, Aeon, Naglfar Fleet Issue,
  Azariel). The ranking and the equal-run rule are unchanged. The hull fragment shader now
  declares about 122 uniform vectors against WebGL 2's floor of 224 (it was 106). The loop still stops at the
  hull's own count, so only the 31 hull and faction pairs with more than 8 lights run more turns than before;
  a turn for a light out of reach is a subtraction, two dot products and a compare.
- **A light under level 1 is not written.** Level is the brightest channel of colour times brightness times
  radius, after lights at one place are joined. Measured with one white light at a real light's place on the
  Hulk and the Nyx, 900 px renders: the largest change to any pixel is 3 of 255 at level 0.5, 5 to 6 at level
  1 with under 50 pixels moving by more than 3, and 10 at level 2. That floor drops 237 lights on 17 hulls and
  leaves 8 hulls with none (Condor, Crow, Raptor, Whiptail, Ibis and Taipan, Heron, Buzzard, Malice). The build
  prints `too faint to show, under a level of 1`. The floor is taken before the cap, so a faint light never
  takes a place or counts as cut by the cap.
- **A glow decal is kept by its lit area times its intensity.** Area is the box's two plane extents for a flat
  decal and the band round its axis for a cylindrical one; intensity is the number the tint already carries
  (squared for a flat decal). A hull draws at most 4 pairs of textures and 16 decals. The decals are taken
  strongest first: one is kept while there is room for it, and for its pair if no kept decal uses that pair
  yet. So the pairs drawn are those of the strongest decals, and a pair of many faint decals cannot push out
  a pair with one strong one (the first version ranked pairs by the sum of their decals and could). What is
  kept stays in the file's order. Each pair is one more draw of the painted parts every frame, so the worst
  hull pays 4 (16 hulls), then 3 (16), 2 (45) and 1 (98); the barges paid 2 and still do. The limit of 4 is
  the build's alone: the client draws every set an entry lists and has no number for it. Seven hulls lose
  decals, all to the pair limit, 70 in all: Revelation Navy Issue 30 of 39, Coercer Navy Issue 12 of 19, Aeon
  9 of 16, 'Prometheus' Fortizar 6 of 10 (ten signs, ten textures), 'Draccous' Fortizar 5 of 10, Revenant 4
  of 11, Wyvern 4 of 9. That is 7 more than the summed rule dropped: it favoured pairs with many decals. After
  the pair limit no hull holds more than 11, so the limit of 16 cuts nothing today. The build prints one line
  naming the hulls. Pairs are not merged into an atlas: the masks repeat, and a cell of an atlas cannot.
- **Still left out of the glow decals, as before.** Sets with a `visibilityGroup`, and decals in a mirrored box:
  26 on 12 hulls (Badger, Tayra, Bustard, Manticore, Drake, Nighthawk, Marshal, Python, Pioneer and its
  Consortium Issue, Outrider, Perseverance), each a build line.
- **The point light term has a ceiling so that it cannot turn plating white.** The summed point light on a
  pixel, before the film curve, is scaled down by one factor once its brightest channel passes 0.55, towards a
  limit of 0.8 that it never passes (`POINT_KNEE`, `POINT_PEAK` in `pointLights.ts`, `cappedLight` there and
  in the hull shader, which takes the two numbers from the same constants). One factor for the three channels
  keeps the hue; the curve is continuous at the knee and keeps rising. It is keyed on the brightest channel,
  so a light of one colour is limited as a white one is; a first version keyed on the weakest channel and
  never limited a saturated light. The two numbers were chosen by eye from the renders and are ours, not the
  game's. What it does: in four views of the 39 lit hulls of the 44-hull build, no view gains a white pixel
  (every channel 250 or more) from the lights, and pixels the lights push to 254 in any channel are down to
  at most 10 a view (Wyvern 8 and 10, Erebus 2, Zirnitra 2, Machariel 2, Algos 1; before the ceiling the Aeon
  had 261, the Hulk 117). What it does not do: it limits how bright a lit face gets, not how far a light
  reaches, so a long-reach light still tints a whole face with its colour, which is why the five hulls above
  are off; and it leaves the sun, the glow decals and the effects alone (the 'Draccous' Fortizar's 12 pixels
  at 254 are a glow decal).
- **The Hulk's trench, measured again.** Same view and crop as #7314 (yaw -1.9, pitch 0.42, 1,400 px, crop
  480,600 to 960,700) against the owner's recording frame (crop 770,400 to 1110,520), brightest tenth of the
  crop: develop (7 lights, no ceiling) hue 195, saturation 0.16, mean luma 73.9, top colour 178/205/214; this
  branch (11 lights, ceiling) hue 197, saturation 0.20, mean 71.9, top 158/186/197; the recording hue 197,
  saturation 0.36, mean 49.2. The ceiling does engage on the trench, and it moves it towards the recording:
  less washed out, not less blue. Capture 18 shows both.
- **What changed for the ten hulls of the first slice.** The six barges' `glows` and `glowTints` and the three
  lit SoCT hulls' `pointLights` are byte for byte what they were. The six barges' `pointLights` grow, with the
  old entry as the first part of the new one: Procurer and Skiff 7 to 9 lights, Covetor and Hulk 7 to 11,
  Retriever and Mackinaw 5 to 13. The added ones are the haze lights and rear corner lights the cap of 8 cut
  (levels 30 to 83 against the trench's 1,344). With the ceiling, the Hulk moves on 1,755 to 3,410 pixels of an 800 px
  render by at most 98 of 255 against develop, and its pixels at 254 in a channel fall from 249 to 19 in the
  front view. The
  Praxis gains 4 glow decals, which change no pixel by more than 3. In a 44-hull build every other key of
  `skins.json` and all 317 earlier files are identical.
- **A client from before this change reads the new index safely, and may clip capitals.** It takes the first 8
  lights of an entry, which are the 8 brightest, though it may split a mirrored pair at the cut, and it has
  no ceiling, so lit capital hulls (Aeon, Wyvern, Archon, Erebus, Avatar) can clip to white on it until it
  updates. It draws the glow decals as the new client does.
- **Size.** Measured on the three keys alone over all 360 hulls: `pointLights` 42.9 KB (10.5 KB gzipped, from
  3.3 KB), `glows` and `glowTints` 115.4 KB (28.8 KB gzipped, from 4.0 KB); about 152 KB more JSON, 37 KB
  gzipped. 206 more textures in `planes/`; the 201 of the first rule were 394 KB, the 206 were not converted
  again.
- **Most hulls with lights are still dark, and why.** 121 hulls get lights; the earlier count of about 292 was of
  hulls whose files hold a light at all. The build still leaves out a light driven by a curve it cannot read
  (87 hulls), a light it cannot read (73), a spot light (76), a light the ship's state steers (45), haze lights
  on a bone (27) or following the engines (24), and lights on a turning part (25). A trial in a scratch script,
  not shipped: reading two more members, `Tr2PointLight.rotation` and `EveChildContainer.alwaysOn`, would light
  about 29 more hulls (163 with the five above counted), and four further members 185; their types were guessed from their size and their
  meaning was not checked, and the class table is being changed by other work.
- **Not verified.** Renders are headless Chromium on SwiftShader, four views of 44 hulls, before and after; no
  phone was timed. The fleet counts come from the build's functions run over every hull without textures or
  meshes. The 'Prometheus' Fortizar's signs did not show in any of the four views. Nothing was compared with
  the game.
