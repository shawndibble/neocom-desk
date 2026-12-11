# Scope decisions — The ring shades the ship's recesses from a per-vertex bake (issue #7314)

_Recorded 2026-12-11 · issue #7314._

- **This does not meet the issue's criteria.** Three of them fail, measured (headless Chromium, SwiftShader):
  - The Hulk trench gap is not closed. Its mean goes 77 to 70 against the owner's frame at 49, and its colour
    does not move (hue 195, saturation 0.15 to 0.16 against 197 and 0.36). Occlusion is not its cause: the
    trench floor is open to the sky. The cause is the level of the ring's ambient and sky reflection against
    the game's dark scene.
  - The Stratios bay with its forcefield on is about 30 percent over the game (100 against 75 to 77, from
    110), because the forcefield sheet is drawn over the wall and is not shaded.
  - Open plating darkens 3 to 7 percent on the Hawk, Dominix and Nyx, where the issue asks for open surfaces
    unchanged.
- **Finely detailed hulls darken far more.** The Rifter (`mf4_t1`, 37,910 triangles) loses 16 to 18 percent of
  its whole-ship mean from two angles, the brighter half 15 to 17 percent. This is its geometry, not a fault
  of the bake: its faces agree with their normals (99.6 percent), it has no floating pieces, and casting from
  the middle of each face gives a lower figure than the vertices do (0.375 open by area against 0.405), so
  the darkening is not spread from creases across open plates. Only 21 percent of its surface is three
  quarters open; the rest is trusses, layered plates and what lies under them. Of 32 hulls sampled, those
  with a mean under 0.45 or more than a fifth of their vertices under one eighth open are the Rifter, Omen
  (`ac4_t1`), Stabber, Leshak, Avatar and the three Upwell structures tried (Raitaru, Astrahus, Keepstar);
  the plainer hulls sit at 0.53 to 0.73.
- **What it does do.** A bay wall with its planes off drops from 58 to 34 and loses its sky tint (saturation
  0.27 to 0.10), and crevices between parts darken.
- **The game has no occlusion texture for a hull; it darkens recesses on screen, and the ring had nothing in
  its place.** A hull's areas name seven maps (albedo, roughness, normal, paint mask, material, dirt, glow).
  The normal maps are two-channel (BC5), so no third channel hides there; the `_o` files a hull has are
  844-byte low-detail stubs, and the packed `_no` layout is used by five Upwell structures and a test case.
  The live hull shader (`unpacked_quadv5.sm_hi`, build 3798390, disassembled) binds those maps plus the
  reflection, the shadow map and `SSAOMap`: the screen-space occlusion pass (`Tr2SSAO`, on by default, strength
  1). It reads that map by pixel and multiplies the whole lit sum by it (ambient, reflection and the sun's
  diffuse and specular), before fog; glow is added after, unshaded.
- **The ring multiplies the same sum by a baked per-vertex value.** `scripts/lib/hologramOcclusion.mjs` casts 64
  cosine-weighted rays from each vertex and stores the share that leaves the hull, one byte a vertex. The
  client reads it in the vertex shader by vertex index and multiplies sun, ambient and reflection by it; glow,
  point lights, decals, planes and effects are untouched. No render target, no depth pass, nothing per frame:
  one texel fetch a vertex, one varying, one multiply a pixel, the same on a phone. The shader file holds no
  loop over dynamic lights, so whether the game shades point lights this way is not known; they are left
  alone.
- **Baked where the ring first shows the parts.** A hull with keyed parts (the Hulk's domes and struts) is
  baked with them placed at the start of their loop (`restPlaced` in `scripts/lib/hologramMoves.mjs`), not as
  bound; bound, those parts sit inside the hull and came out black. The shading then stays fixed while a part
  moves through its loop. Only the front of a triangle blocks a ray, so a vertex buried in a neighbouring part
  is shaded by what lies outside that part.
- **Additive.** `skins.json` gains `occlusion.<hull> = { file, vertices }` and the build an `occlusion/` folder
  (5 to 25 KB a hull); on a six-hull build every other key is byte for byte what it was and all 40 earlier
  files are identical. A skin without the key, a file that fails to load, or one baked for another vertex
  count draws as before.
- **Known limits of the bake.** Only the front of a triangle blocks a ray, so a single-sided sheet seen from
  behind hides nothing. Vertices at one place with one normal are welded and share a value; vertices at one
  place with different normals are shaded apart, so a hard edge can step. The ray starts one position step
  (the hull's longest side over 4095) off the surface, pulled toward the faces it belongs to; a coarse ball
  stored in such steps comes out open all over. Point lights are not shaded. A hull without keyed parts is
  baked against only the triangles the client keeps after dropping its floating pieces
  (`dropFloatingPieces`, the client's own module); a hull with keyed parts is baked against all its
  triangles, because the client decides those pieces from every pose of the loop, which the build does not
  replay, so a hidden adrift piece on such a hull can still darken what is beside it. Which hulls that touches
  has not been listed.
- **Build cost.** 0.15 to 0.25 ms a vertex: the Hulk 3 s, the Nyx 4 s, `angt1_t1` (70,466 vertices) 12 s,
  `uw_mm01` (113,709 vertices, the largest) 28 s. Over the 360 hulls (4.85 million triangles) that is about
  20 minutes on top of a 20-minute build, estimated, not timed.
- **Rules out** a screen-space pass (a depth target and a second pass on a phone), a per-pixel occlusion
  texture (the hulls' texture space is shared between parts, so one texel has many places), and tuning the
  strength by eye: the value is the measured open sky, applied at full strength as the game applies its own.
