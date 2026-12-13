# Fleet ops: plan and mockups

Research: [docs/research/fleet-ops.md](../../../research/fleet-ops.md). Status: proposal, nothing built.

## Decided by the owner

- Fleet ops is its own section, shown in other places. It is not part of Communities.
- Audiences: just me, Community, corp, alliance, public link.
- Waitlist, op sign-ups and tracked ops are all wanted.
- Attendance records every pilot in the fleet, app user or not. No opt-in: CCP serves the list to the boss through ESI.
- Tracking runs in the boss's tab by default. The boss can pick server tracking for an op to cover the whole fleet.
- Attendance: 1 year on the device, at most 30 days on our server, there to be downloaded.
- A public link shows the op and the visitor's own sign-up. No names or counts of other pilots.
- Background checks: the three tiers below.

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
- The server's attendance is a relay, not the record: it is deleted 30 days after the op ends. The app copies it into Dexie, which keeps it for 1 year.
- A linked in-game calendar event is stored by event id; its time and title are read from ESI.

## Flow

1. Create (or make one from an in-game event). Pick audience, doctrine, sign-ups on/off, waitlist on/off.
2. Sign-ups until start. Calendar and alerts show the op.
3. Start tracking, in this tab or on our server. Waitlist opens; boss invites from it; attendance accrues.
4. End. Report; attach Fleet Payout and SRP claims.

## Background checks

| Tier | Who | What | Consent |
|---|---|---|---|
| Public checks | Creator or FC, on any sign-up or waitlist row | Corp history, kill history, standings against a watchlist | None; public data |
| Fit and skill check | Every waitlist entry that asks for it | Skills and implants against the Doctrine Fit, read once | Pilot grants at x-up; no sign-in stored (ADR 0033 pattern) |
| Full Vetting | Corp reviewers only | Existing Vetting review | Existing flow; the op only links to it |

Full Vetting is not repeated per fleet: it asks for wallet, mail and contracts.

## Phone cards

On a phone every table becomes a compact card: name on the first line with the one figure that matters on its right, then one line of detail. This uses `DataTable`'s existing `stackLayout="dense"`; no new component. Columns a phone does not need are filtered out before the table gets them (`usePhoneColumns`), because `phoneHidden` applies only to the table layout, not to cards.

| Cards | On the card | Pattern taken from |
|---|---|---|
| Waitlist | Ship, role, fit check, wait time, Public checks and Invite | [Apple Invites guest list](https://mobbin.com/screens/93e6c76c-c79b-4494-8cff-b61c72736251): actions on the person's row |
| Sign-ups | Grouped Coming and Maybe, role and ship | [WhatsApp event](https://mobbin.com/screens/059ecbd9-1c1e-440d-8120-370b691f6e69): grouped by answer |
| Attendance | Minutes, ship, system, timeline across the card; a doctrine label only when something is off | [Luma guest list](https://mobbin.com/screens/dcc1e158-4cd0-40f4-ac72-ffe9eb3b1ee2): one status per person |
| Stats | Ops count on the right, the rest in one line | [Beli leaderboard](https://mobbin.com/screens/6c8c2ab7-5171-4041-b586-e717aed36b6c) |
| Ops list | Time, audience, count | [Meetup events](https://mobbin.com/screens/b99188cb-7a5a-4d08-8bb5-fe86cd4cba50) |

## Screens mocked

Fleets section (`/fleets`)
- [x] Ops list: Upcoming, Live, Past; audience filter; empty states
- [x] Op detail: Overview, Sign-ups, Waitlist, Attendance, Report, Linked tabs
- [x] Stats: regulars, gone quiet, FC stats, role coverage
- [x] Create and edit op dialog; audience picker
- [x] x-up dialog and sign-up dialog
- [x] FC waitlist board with invite
- [x] Public check popover
- [x] Permission prompts; start tracking (this tab or our server); tracking states: tab, server, paused (no reads, boss changed), not boss
- [x] Public link page, signed out and signed in

Rest of the app
- [x] Rail, mobile More sheet
- [x] Ctrl+K: pages, ops results, commands
- [x] Calendar: Fleet op kind, filter, map, rail, phone ticker, linked in-game event
- [x] Overview and Corp Board widgets
- [x] Community ops tab; Payouts "From op"
- [x] SRP op picker and "Not on a tracked op" flag
- [x] Alerts events
- [x] Settings permissions, FAQ entry, delete my data
- [x] Show Info: ops section on character, corp, alliance
- [x] Right-click menus: new rows, Corp Members, Community Members, Calendar rows. Contacts, Pilot Lookup and the Calendar event dialog get no new menu (§6c forbids a one-action menu); those pilot actions are in Show Info

## Server tracking

The option for a fleet where gaps matter. A server job reads the boss's fleet once a minute until the op ends.

- Needs a new narrow grant (`esi-fleets.read_fleet.v1` only) whose refresh token is sent to the server. That breaks the refresh-token rule in CLAUDE.md as written, so it needs its own ADR before build.
- The token is deleted when the op ends or the boss turns it off.
- If fleet boss passes to someone else, the server cannot read any more. The new boss has to start tracking.

## Open questions

Build and data
1. Does the app download finished ops by itself when it is opened, or only when asked? Mocked: by itself, plus a file export on Report.
2. Corp and alliance stats only cover ops this device downloaded in time. A leader who is away for 30 days has a hole. Is that acceptable?
3. Who can download attendance: the creator and boss only, or the whole audience?
4. A "waitlist invite sent" alert is only useful at once, so it needs a server push while the app is closed.

Screens
5. Report is hidden while an op is live. Right?
6. Should the boss land on Waitlist when opening a live op?
7. Should someone who has lost fleet boss be able to x-up?
8. Role coverage compares against a "usual fleet". What defines it: the doctrine, or a corp setting?
9. SRP's "Not on a tracked op" should only show for losses after the corp started tracking, or every old claim gets it.
10. The 30 days covers attendance. How long do the op itself and its sign-ups stay on the server?

## Screens

Orange dashed boxes mark components that do not exist yet. Portraits show "?" because the story shell only knows its sample characters. Stories live in `src/mockups/Fleet*.stories.tsx`; re-shoot one with `npm run ui:shot -- <story id>`. Today versus proposed is below for Community and SRP; compare other changed pages (Calendar, Show Info, Corp Board, Overview) with the running app.

**Fleets: list:** [empty-phone](screens/mockups-fleetopslist--empty-phone.png), [empty](screens/mockups-fleetopslist--empty.png), [filtered-to-nothing](screens/mockups-fleetopslist--filtered-to-nothing.png), [live](screens/mockups-fleetopslist--live.png), [past](screens/mockups-fleetopslist--past.png), [row-menu](screens/mockups-fleetopslist--row-menu.png), [upcoming-phone](screens/mockups-fleetopslist--upcoming-phone.png), [upcoming](screens/mockups-fleetopslist--upcoming.png)

**Fleets: one op:** [attendance-ended](screens/mockups-fleetopsdetail--attendance-ended.png), [attendance-live](screens/mockups-fleetopsdetail--attendance-live.png), [attendance-phone](screens/mockups-fleetopsdetail--attendance-phone.png), [invite-permission](screens/mockups-fleetopsdetail--invite-permission.png), [linked](screens/mockups-fleetopsdetail--linked.png), [not-fleet-boss-phone](screens/mockups-fleetopsdetail--not-fleet-boss-phone.png), [not-fleet-boss](screens/mockups-fleetopsdetail--not-fleet-boss.png), [overview-phone](screens/mockups-fleetopsdetail--overview-phone.png), [overview](screens/mockups-fleetopsdetail--overview.png), [public-check-phone](screens/mockups-fleetopsdetail--public-check-phone.png), [public-check](screens/mockups-fleetopsdetail--public-check.png), [read-permission-phone](screens/mockups-fleetopsdetail--read-permission-phone.png), [read-permission](screens/mockups-fleetopsdetail--read-permission.png), [report-phone](screens/mockups-fleetopsdetail--report-phone.png), [report](screens/mockups-fleetopsdetail--report.png), [roster-menu](screens/mockups-fleetopsdetail--roster-menu.png), [sign-ups-phone](screens/mockups-fleetopsdetail--sign-ups-phone.png), [sign-ups](screens/mockups-fleetopsdetail--sign-ups.png), [tracking-on-server](screens/mockups-fleetopsdetail--tracking-on-server.png), [tracking-paused-boss-changed](screens/mockups-fleetopsdetail--tracking-paused-boss-changed.png), [tracking-paused-tab-closed](screens/mockups-fleetopsdetail--tracking-paused-tab-closed.png), [waitlist-phone](screens/mockups-fleetopsdetail--waitlist-phone.png), [waitlist](screens/mockups-fleetopsdetail--waitlist.png)

**Fleets: stats:** [stats-phone](screens/mockups-fleetopsstats--stats-phone.png), [stats](screens/mockups-fleetopsstats--stats.png)

**Fleets: dialogs:** [create-phone](screens/mockups-fleetopsdialogs--create-phone.png), [create](screens/mockups-fleetopsdialogs--create.png), [edit](screens/mockups-fleetopsdialogs--edit.png), [sign-up-phone](screens/mockups-fleetopsdialogs--sign-up-phone.png), [sign-up](screens/mockups-fleetopsdialogs--sign-up.png), [track-phone](screens/mockups-fleetopsdialogs--track-phone.png), [track-server](screens/mockups-fleetopsdialogs--track-server.png), [track](screens/mockups-fleetopsdialogs--track.png), [x-up-paste](screens/mockups-fleetopsdialogs--x-up-paste.png), [x-up-phone](screens/mockups-fleetopsdialogs--x-up-phone.png), [x-up](screens/mockups-fleetopsdialogs--x-up.png)

**Public link page:** [signed-in-phone](screens/mockups-fleetopspublic--signed-in-phone.png), [signed-in](screens/mockups-fleetopspublic--signed-in.png), [signed-out-phone](screens/mockups-fleetopspublic--signed-out-phone.png), [signed-out](screens/mockups-fleetopspublic--signed-out.png)

**Rail and More sheet:** [more-sheet-phone](screens/mockups-fleetshellnav--more-sheet-phone.png), [rail](screens/mockups-fleetshellnav--rail.png)

**Ctrl+K:** [search-by-title](screens/mockups-fleetshellpalette--search-by-title.png), [search-fleet-phone](screens/mockups-fleetshellpalette--search-fleet-phone.png), [search-fleet](screens/mockups-fleetshellpalette--search-fleet.png)

**Calendar:** [day-ticker-phone](screens/mockups-fleetshellcalendar--day-ticker-phone.png), [kind-filter](screens/mockups-fleetshellcalendar--kind-filter.png), [month](screens/mockups-fleetshellcalendar--month.png)

**Overview and Corp Board:** [corp-board-phone](screens/mockups-fleetshellwidgets--corp-board-phone.png), [corp-board](screens/mockups-fleetshellwidgets--corp-board.png), [overview-empty](screens/mockups-fleetshellwidgets--overview-empty.png), [overview-phone](screens/mockups-fleetshellwidgets--overview-phone.png), [overview](screens/mockups-fleetshellwidgets--overview.png)

**Show Info:** [alliance](screens/mockups-fleetshellshowinfo--alliance.png), [character-phone](screens/mockups-fleetshellshowinfo--character-phone.png), [character](screens/mockups-fleetshellshowinfo--character.png), [corporation](screens/mockups-fleetshellshowinfo--corporation.png), [hidden-from-viewer](screens/mockups-fleetshellshowinfo--hidden-from-viewer.png)

**Right-click menus:** [calendar-event-dialog](screens/mockups-fleetappmenus--calendar-event-dialog.png), [community-members-phone](screens/mockups-fleetappmenus--community-members-phone.png), [community-members](screens/mockups-fleetappmenus--community-members.png), [corp-members-phone](screens/mockups-fleetappmenus--corp-members-phone.png), [corp-members](screens/mockups-fleetappmenus--corp-members.png)

**Community and Payouts:** [ops-tab-empty](screens/mockups-fleetappcommunity--ops-tab-empty.png), [ops-tab-phone](screens/mockups-fleetappcommunity--ops-tab-phone.png), [ops-tab](screens/mockups-fleetappcommunity--ops-tab.png), [payout-detail-phone](screens/mockups-fleetappcommunity--payout-detail-phone.png), [payout-detail](screens/mockups-fleetappcommunity--payout-detail.png), [payout-from-op-phone](screens/mockups-fleetappcommunity--payout-from-op-phone.png), [payout-from-op](screens/mockups-fleetappcommunity--payout-from-op.png), [payout-import-from-fleet](screens/mockups-fleetappcommunity--payout-import-from-fleet.png)

**SRP:** [detail-not-tracked-phone](screens/mockups-fleetappsrp--detail-not-tracked-phone.png), [detail-not-tracked](screens/mockups-fleetappsrp--detail-not-tracked.png), [detail-on-op](screens/mockups-fleetappsrp--detail-on-op.png), [file-not-tracked-phone](screens/mockups-fleetappsrp--file-not-tracked-phone.png), [file-not-tracked](screens/mockups-fleetappsrp--file-not-tracked.png), [file-on-op-phone](screens/mockups-fleetappsrp--file-on-op-phone.png), [file-on-op](screens/mockups-fleetappsrp--file-on-op.png), [queue-phone](screens/mockups-fleetappsrp--queue-phone.png), [queue](screens/mockups-fleetappsrp--queue.png)

**Alerts:** [feed-phone](screens/mockups-fleetappalerts--feed-phone.png), [feed](screens/mockups-fleetappalerts--feed.png), [settings-phone](screens/mockups-fleetappalerts--settings-phone.png), [settings](screens/mockups-fleetappalerts--settings.png)

**Settings, FAQ, delete data:** [delete-data-phone](screens/mockups-fleetappsettings--delete-data-phone.png), [delete-data](screens/mockups-fleetappsettings--delete-data.png), [faq-phone](screens/mockups-fleetappsettings--faq-phone.png), [faq](screens/mockups-fleetappsettings--faq.png), [permissions-phone](screens/mockups-fleetappsettings--permissions-phone.png), [permissions](screens/mockups-fleetappsettings--permissions.png)

## Today and proposed

| Page | Today | Proposed |
|---|---|---|
| Communities | [today](today/pages-communities--list-1440.png) | [Fleet ops tab](screens/mockups-fleetappcommunity--ops-tab.png) |
| SRP, pilot | [today](today/pages-srp--main-1440.png) | [filing with an op](screens/mockups-fleetappsrp--file-on-op.png) |
| SRP, officer queue | [today](today/pages-corpsrpofficer--queue-1440.png) | [queue with flag](screens/mockups-fleetappsrp--queue.png) |
