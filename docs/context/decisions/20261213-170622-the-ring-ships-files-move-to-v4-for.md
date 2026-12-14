# Scope decisions — The ring ship's files move to v4 for more lights

_Recorded 2026-12-13._

- **The app reads `hologram-skins/v4/` and package 0.1.5, which draws up to 1024 lights (it was 64).** Dev and
  production share the bucket, and the released 0.1.4 viewer stops moving a hull's parts when its skin carries more
  than 64 lights, so the new build is published beside `v3/`, which is left in place.
