# Scope decisions — Video harness is committed under scripts/dev/video (issue #6907)

_Recorded 2026-12-03 · issue #6907._

- **The video harness lives in the repo, not in tarballs.** `scripts/dev/video` holds the shared world, the recording kit, one scene folder per video and thin capture specs. It is typechecked with the tests project and its pure modules have unit tests; browser runs stay local, never in CI. This rules out restoring `capture-specs-v*.tgz` into each new video.
- **Only V11 and the world smoke spec are ported.** Earlier videos (D1-D15, V1R, V6, V7) are published and stay in their tarballs; V12 moves over once its captures are final.
- **Deferred to follow-ups.** A `defineScene` merge API, a shared `openScene`/`signInAs`, one ESI layer, routing `world/` dates through `sceneClock`, and porting V12 wait until V12's captures are final, so the seam is shaped by two real scenes. `sceneClock` exists with tests but only new scenes use it.
- **Typecheck scope.** `scripts/dev/sandbox` is typechecked alongside the video harness because the world imports it.
