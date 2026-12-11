# Scope decisions — The ring shades the ship's recesses from a per-vertex bake (issue #7314)

_Recorded 2026-12-11 · issue #7314._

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
- **What it does and does not fix (headless Chromium, SwiftShader).** A bay wall with its planes off drops
  from a mean of 58 to 34, and its bluish sky tint goes (saturation 0.27 to 0.10). With the forcefield
  sheet on, the Stratios bay goes 110 to 100 against the game's 75 to 77: the sheet is drawn over the wall
  and is not shaded, so most of that gap is the sheet's own brightness. The Hulk trench's mean goes 77 to 70
  (owner's frame 49) and its colour does not move (hue 195, saturation 0.15 to 0.16 against 197 and 0.36): the
  trench floor is open to the sky, so occlusion is not why it is pale; the ring's bright sky reflection and
  ambient are. Open plating darkens too, because distant parts of a hull hide some of its sky: the brighter
  half of the ship falls 3 to 7 percent on the Hawk, Dominix and Nyx (whole ship 4 to 7 percent).
- **Rules out** a screen-space pass (a depth target and a second pass on a phone), a per-pixel occlusion
  texture (the hulls' texture space is shared between parts, so one texel has many places), and tuning the
  strength by eye: the value is the measured open sky, applied at full strength as the game applies its own.
