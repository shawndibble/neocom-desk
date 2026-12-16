# Scope decisions — Visitor mode: Industry builds a Visitor makes (issue #7517)

_Recorded 2026-12-15 · issue #7517._

- **A Visitor's build plans and groups are stored under owner id -1.** Same Dexie `buildPlans` rows and `sync.industryBuildGroups` setting, no schema change. Owner -1 never syncs (`scheduleSync` skips it).
- **First sign-in adopts them.** `addCharacter` re-keys every -1 plan and group to the new Character, then syncs. A second Character added later gets nothing.
- **Pilot data stays out.** A Visitor has no owned blueprints, skills, stock, jobs, standings or logs: public defaults with one label (`industry.visitorAssumptions`), and the sign-in card where the part needs the pilot (running jobs, owned-blueprint ranking, Logs).
- **Known limit.** Market-wide Opportunities skill gating sees no pilot skills for a Visitor, so rows are not gated by skills.
