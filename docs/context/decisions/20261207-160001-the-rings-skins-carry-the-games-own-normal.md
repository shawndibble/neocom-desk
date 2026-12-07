# Scope decisions — The ring's skins carry the game's own normal maps at native size

_Recorded 2026-12-07._

- **Supersedes the skin-layer bullet of the 20261207-115454 decision on size and normals.** Each texture set keeps its albedo's own size up to 2048 px (not 512 or 1024 square), and the client's own NormalMap becomes a second file, `<set>.<hash>.n.webp` (RGB, x and y in red and green), listed in `skins.json` as `normals` (set name to normal file, hashed on its own bytes, lossless so tilt detail is not smeared by chroma subsampling). The ring uses it in place of the hologram package's normal map for that part, and falls back to the package's when a set has none or it fails to load. The dirt layer is still left out: ships stay clean.
- **Lighting is tuned against the game:** a stronger, darker key, less fill and ambient so shadowed sides go dark, a stronger normal tilt, and light sprites capped in size.
