# Scope decisions — Bulk add to plan writes a goal milestone (issue #6980)

_Recorded 2026-12-03 · issue #6980._

- **A bulk add that carries a goal writes a Plan Milestone on the last added entry.** Supersedes the "auto-creating one from add-to-plan" out-of-scope note in 20260923-220037, approved by the owner on #6980. A saved fit writes the fit-goal milestone (re-anchors itself); a hull, certificate or blueprint gate writes a plain named one. A milestone the pilot already put on that anchor is kept.
- **Single-skill adds (one entry) write none.** Undo (`removeEntries`) drops any milestone anchored on a removed entry.
