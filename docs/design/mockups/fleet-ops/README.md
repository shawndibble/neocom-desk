# Fleet ops: plan and mockups

Research: [docs/research/fleet-ops.md](../../../research/fleet-ops.md). Status: proposal, nothing built.

## Decided by the owner

- Fleet ops is its own section, shown in other places. It is not part of Communities.
- Audiences: just me, Community, corp, alliance, public link.
- Waitlist, op sign-ups and tracked ops are all wanted.

## Words

| Word | Meaning |
|---|---|
| Fleet Op | One planned or run fleet. State: planned, live, done, or cancelled. |
| Creator | The Character who made the op and manages it. |
| Boss | The Character who is fleet boss in game. Only the boss can read membership. |
| Audience | Who can see the op: just me, a Community, a corp, an alliance, or anyone with the link. |
| Sign-up | "I plan to come", before the op, with a role and ship. |
| Waitlist | A live queue for pilots who want an invite now, with a fit. |
| Attendance | Time each pilot was seen in fleet while tracking ran. |

Not used, because the glossary or app already owns them: Fleet board (D-Scan), Member (Community), Request, Claim, Payout, Roster Baseline.

## The Fleet Op record (proposed, becomes an ADR when approved)

- Firestore `fleetOps/{id}`, written only through callables (ADR 0021 pattern). Subcollections `signups`, `waitlist`, `attendance`.
- Server checks audience from the caller's short-lived access token: corp and alliance by public affiliation (ADR 0026 pattern), Community by membership.
- Additive only; dev and production share one Firebase project.
- Attendance is stored as per-pilot intervals (joined, left, hull, system), not one row per reading.
- A linked in-game calendar event is stored by event id; its time and title are read from ESI.

## Flow

1. Create (or make one from an in-game event). Pick audience, doctrine, sign-ups on/off, waitlist on/off.
2. Sign-ups until start. Calendar and alerts show the op.
3. Start tracking. Waitlist opens; boss invites from it; attendance accrues.
4. End. Report; attach Fleet Payout and SRP claims.

## Background checks

| Tier | Who | What | Consent |
|---|---|---|---|
| Public checks | Creator or FC, on any sign-up or waitlist row | Corp history, kill history, standings against a watchlist | None; public data |
| Fit and skill check | Every waitlist entry that asks for it | Skills and implants against the Doctrine Fit, read once | Pilot grants at x-up; no sign-in stored (ADR 0033 pattern) |
| Full Vetting | Corp reviewers only | Existing Vetting review | Existing flow; the op only links to it |

Full Vetting is not repeated per fleet: it asks for wallet, mail and contracts.

## Screens to mock

Fleets section (`/fleets`)
- [ ] Ops list: Upcoming, Live, Past; audience filter; empty states
- [ ] Op detail: Overview, Sign-ups, Waitlist, Attendance, Report, Linked tabs
- [ ] Stats: regulars, gone quiet, FC stats, role coverage
- [ ] Create and edit op dialog; audience picker
- [ ] x-up dialog and sign-up dialog
- [ ] FC waitlist board with invite
- [ ] Public check popover
- [ ] Permission prompts; tracking states: running, paused (tab closed, boss changed), not boss
- [ ] Public link page, signed out and signed in

Rest of the app
- [ ] Rail, mobile More sheet
- [ ] Ctrl+K: pages, ops results, commands
- [ ] Calendar: Fleet op kind, filter, map, rail, phone ticker, linked in-game event
- [ ] Overview and Corp Board widgets
- [ ] Community ops tab; Payouts "From op"
- [ ] SRP op picker and "Not on a tracked op" flag
- [ ] Alerts events
- [ ] Settings permissions, FAQ entry, delete my data
- [ ] Show Info: ops section on character, corp, alliance
- [ ] Right-click menus: new and existing rows

## Open questions

1. Where does tracking run: the boss's open tab (no new server token), or a server tracker under a new narrow grant (needs an ADR)? Mockups work for both.
2. How long is attendance kept for pilots who never signed in, and who sees it?
3. What does a public-link visitor see: the op only, or also who is coming?
