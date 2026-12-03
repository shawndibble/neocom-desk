# Scope decisions — Functions ESI compatibility date moves to 2026-11-19 (issue #6924)

_Recorded 2026-12-03 · issue #6924. Changes one rule of `20261203-142141-web-esi-compatibility-date-moves-to-2026-11.md`._

- **Cloud Functions (`functions/src/esiClient.ts`) move from 2026-08-04 to 2026-11-19, the web client's date.** ESI's changelog between the two dates holds only the SKINR routes (unused) and the retired static `/universe/*` routes; `src/esi/registry.test.ts` proves the functions call none of them. The `/universe/names`, `/universe/ids` and `/universe/structures` routes they do call are dynamic and unchanged. The build scripts (`scripts/lib/constants.mjs`) stay on 2026-08-04: they are not part of this deploy.
