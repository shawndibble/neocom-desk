# Scope decisions — SDE refresh keys on build and release, and bakes from CCP after a Fuzzwork lag (issue #6970)

_Recorded 2026-12-03 · issue #6970._

- **The nightly refresh compares build and release id, not build alone.** CCP says build numbers are not unique: several releases share one. The release id is `releaseDate` from CCP's `latest.jsonl` / `_sde.jsonl`, compact form `20261202T110648Z`, stamped as `ccpRelease` in `scripts/sde-build.json`. A stamp with no `ccpRelease` counts as current for its build. The cache key and PR branch carry the release too.
- **After 3 days of Fuzzwork lag the refresh bakes from CCP anyway** with `SDE_ALLOW_BUILD_MISMATCH=1`, instead of failing and waiting forever. The PR's CI gates the mixed data. Rules out: alert-only on lag.
- **The check reads CCP's `latest.jsonl`, not the zip name.** The bake still reads the zip; a renamed zip fails with a message naming `ZIP_NAME`. Rules out: a per-table JSONL fallback.
