# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the label strings used in this repo's issue tracker.

| Canonical role    | Label in our tracker | Meaning                                  |
| ----------------- | -------------------- | ---------------------------------------- |
| `needs-triage`    | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`      | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent` | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human` | `ready-for-human`    | Requires human implementation            |
| `wontfix`         | `wontfix`            | Will not be actioned                     |

Category roles: `bug`, `enhancement` (both already exist as default GitHub labels).

All five state labels exist in the repo. `/next-ticket` grabs open issues carrying `ready-for-agent`.

`in-progress` is a separate, sixth label — not one of the five canonical triage
roles above. It's a concurrency claim marker `/next-ticket` applies for the
duration of a run (see `docs/agents/issue-tracker.md` "Concurrency claim"), not
a triage state.

`hold-for-review` is a modifier, not a triage state. On a `ready-for-agent` ticket it makes `/next-ticket` capture desktop (1440) and mobile (390) screenshots, run a UI/UX review and revision pass, open the PR without arming auto-merge, release the claim and swap the ticket to `ready-for-human`. **Standing rule (Shawn, 2026-12-07): every ticket that adds or changes visible UI gets it.** Bug fixes, refactors and logic-only tickets don't, and keep auto-merging after CI and code review. See `.claude/commands/next-ticket.md` "Hold for review".
