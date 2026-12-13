# Fleet ops: plan and mockups

Research: [docs/research/fleet-ops.md](../../../research/fleet-ops.md). Status: proposal, nothing built.

## Decided by the owner

- Fleet ops is its own section, shown in other places. It is not part of Communities.
- Audiences: Private, Community, corp, alliance, public link.
- Start tracking with nothing planned makes a Private op. Widening it to a corp or Community hands the record to them.
- Waitlist, op sign-ups and tracked ops are all wanted.
- Attendance records every pilot in the fleet, app user or not. No opt-in: CCP serves the list to the boss through ESI.
- Tracking runs in the boss's tab by default. The boss can pick server tracking for an op to cover the whole fleet.
- Attendance: 1 year on the device, at most 30 days on our server, there to be downloaded.
- A public link shows the op and the visitor's own sign-up. No names or counts of other pilots.
- Background checks: the three tiers below.
- Fleet members see the live roster of their own fleet.
- Corp and Community ops belong to the corp and the Community. Officers and admins see all of them.
- Fleet read is a default Permission.
- The waitlist sits under Sign-ups, not in its own tab. It is hidden when empty.
- Every table sorts. Search and role filters appear from 20 rows.
- Past, Live, Fleet stats and Payouts appear only once there is something in them.

## Words

| Word | Meaning |
|---|---|
| Fleet Op | One planned or run fleet. State: planned, live, done, or cancelled. |
| Creator | The Character who made the op and manages it. |
| Boss | The Character who is fleet boss in game. Only the boss can read membership. |
| Audience | Who can see the op: Private (only you), a Community, a corp, an alliance, or anyone with the link. |
| Sign-up | "I plan to come", before the op, Coming or Maybe, with a ship. |
| Waitlist | Who wants an invite and is not in fleet: x-ups while live, and sign-ups past the pilot limit. |
| Attendance | Time each pilot was seen in fleet while tracking ran. |

## Sign-up or waitlist

Time decides, not Coming or Maybe.

- Before the op, a pilot signs up, Coming or Maybe.
- The op has an optional pilot limit (the game's cap is 256). Coming sign-ups past it go on the waitlist in order.
- While the op is live, x-up puts a pilot on the waitlist. An entry leaves when the pilot is seen in fleet.

## Ships

- An op lists the fits it allows, each with a role and a wanted number. Corp ops pick from the SRP doctrine fits; anyone can add their own or a pasted fit.
- A pilot brings a doctrine fit, one of their saved fittings or a pasted fit. They need not own it yet.
- Each ship carries one mark: full, partial (with the difference) or not doctrine. The difference is the SRP doctrine comparison that already exists.
- The skill check says what is missing and which allowed ships the pilot can fly. It reuses the fitting skill check.
- The op type (combat, mining, hauling, other) sets the roles when no fit does.

## What exists already

| Need | Reused |
|---|---|
| Public link header | `ShareShell` |
| Doctrine comparison | `engine/srpDoctrine` |
| Can I fly it | `engine/fittings/fitSkillVerdict` |
| Standing marks | `StandingIcon`, `effectiveStanding` |
| EVE or local time | the `timeFormat` setting |
| Watchlist | the corp Vetting watchlist; Settings edits the same list |
| Fleets shared with a pilot | one more kind in the Interactions tab |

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
4. End. Summary; split a payout, review SRP claims.

## Background checks

| Tier | Who | What | Consent |
|---|---|---|---|
| Public checks | Creator or FC, on any sign-up or waitlist row | Corp history, kill history, standings against a watchlist | None; public data |
| Fit and skill check | Every waitlist entry that asks for it | Skills and implants against the Doctrine Fit, read once | Pilot grants at x-up; no sign-in stored (ADR 0033 pattern) |
| Full Vetting | Corp reviewers only | Existing Vetting review | Existing flow; the op only links to it |

Full Vetting is not repeated per fleet: it asks for wallet, mail and contracts.

## Phone cards

On a phone every table becomes a compact card, using `DataTable`'s existing `stackLayout="dense"`. On Sign-ups and Waitlist the portrait spans two lines, with name, then role, ship and doctrine mark. Columns a phone does not need are filtered out before the table gets them (`usePhoneColumns`), because `phoneHidden` applies only to the table layout.

| Cards | Pattern taken from |
|---|---|
| Waitlist | [Apple Invites guest list](https://mobbin.com/screens/93e6c76c-c79b-4494-8cff-b61c72736251): actions on the person's row |
| Sign-ups | [WhatsApp event](https://mobbin.com/screens/059ecbd9-1c1e-440d-8120-370b691f6e69): grouped by answer |
| Attendance | [Luma guest list](https://mobbin.com/screens/dcc1e158-4cd0-40f4-ac72-ffe9eb3b1ee2): one status per person |
| Stats | [Beli leaderboard](https://mobbin.com/screens/6c8c2ab7-5171-4041-b586-e717aed36b6c) |
| Ops list | [Meetup events](https://mobbin.com/screens/b99188cb-7a5a-4d08-8bb5-fe86cd4cba50) |

## Screens mocked

Fleets section (`/fleets`)
- [x] Ops list, first-run empty state
- [x] Op detail: Overview with doctrine ships, Sign-ups with waitlist, Attendance, Summary
- [x] Payouts; split a payout from the Summary
- [x] Stats: regulars, gone quiet with Archive, FCs
- [x] Create and edit op; x-up and sign-up with the fit picker
- [x] Public checks; standing and note
- [x] Permission prompts; tracking states; server tracking switch
- [x] Public link page on the shared public header

Rest of the app
- [x] Rail and More sheet, with a three-ship icon
- [x] Ctrl+K: pages, live and upcoming ops, commands
- [x] Calendar, Overview widget at every size and view, Corp Board
- [x] Community ops tab; SRP op picker and flag
- [x] Show Info: fleets in the Interactions tab
- [x] Contacts note column; corp watchlist in Settings
- [x] Permissions, FAQ, delete all data, alerts, right-click menus

## Assumed, check these

- Delete all data also removes alliance and public-link ops the user created, since no corp or Community owns them.
- Attendance can be downloaded by the creator and the boss as well as corp officers and Community admins.
- Payouts for corp, alliance and public-link ops need new server storage; today's payout store is per Community.
- Role coverage against a "usual fleet" is dropped from Stats: roles now depend on the op type.
- Corp and alliance Show Info no longer list fleet ops.
- The payout split no longer offers "read the current fleet"; an op supplies the pilots.

## Also decided

- Community Payouts moves to Fleets: Split payout on a finished op, and one Payouts list, with the Community tab as a filtered view of it. New payout stays for loot with no op.
- Payouts and SRP claims for an op are on its Summary.
- Gone quiet: seen in the last 90 days, not in the last 30. So a name drops off by itself after 90 days; Archive removes it sooner.
- A pilot chooses whether to share a skill check, when signing up or at x-up.
- Payouts and Stats, in the rail and Ctrl+K too, appear only once there is something in them.

## Not mocked

Design these when their slice is built.

- The op as an ordinary member sees it (not the creator): no End op, Edit, Cancel or Public checks.
- A planned op and a cancelled op.
- Widening a Private op to a corp or Community, with its warning.
- Attendance showing a tracking gap apart from a pilot leaving.
- Deleting a corp book or a Community that has ops.
- A visitor's existing sign-up on the public link, Coming or Maybe, and the waitlist there.
- The "attendance is tracked" notice in the sign-up and x-up dialogs.
- Where pilot notes are stored, and their line in What we store.

## Server tracking

The settings mockup's standing Grant button is wrong for this: the sign-in is asked for per op.

The option for a fleet where gaps matter. A server job reads the boss's fleet once a minute until the op ends.

- Needs a new narrow grant (`esi-fleets.read_fleet.v1` only) whose refresh token is sent to the server. That breaks the refresh-token rule in CLAUDE.md as written, so it needs its own ADR before build.
- The token is deleted when the op ends or the boss turns it off.
- If fleet boss passes to someone else, the server cannot read any more. The new boss has to start tracking.

## Open questions

Build and data
1. Does the app download finished ops by itself when opened, or only when asked? Mocked: by itself, plus a file export.
2. Corp and alliance stats only cover ops a device downloaded in time. A leader away for 30 days has a hole. Is that acceptable?
3. A "waitlist invite sent" alert is only useful at once, so it needs a server push while the app is closed.
4. The 30 days covers attendance. How long do the op itself and its sign-ups stay on the server?

Screens
5. Should the boss land on Sign-ups when opening a live op?
6. Should someone who has lost fleet boss be able to x-up?
7. SRP's "Not on a tracked op" should only show for losses after the corp started tracking, or every old claim gets it.

## Screens

Orange dashed boxes mark components that do not exist yet. Portraits show "?" because the story shell only knows its sample characters. Stories live in `src/mockups/Fleet*.stories.tsx`; re-shoot one with `npm run ui:shot -- <story id>`. Today versus proposed is below for Community and SRP; compare other changed pages (Calendar, Show Info, Corp Board, Overview) with the running app.

**Fleets: list and payouts:** [empty-phone](screens/mockups-fleetopslist--empty-phone.png), [empty](screens/mockups-fleetopslist--empty.png), [filtered-to-nothing](screens/mockups-fleetopslist--filtered-to-nothing.png), [live](screens/mockups-fleetopslist--live.png), [more-menu-phone](screens/mockups-fleetopslist--more-menu-phone.png), [past](screens/mockups-fleetopslist--past.png), [payouts-phone](screens/mockups-fleetopslist--payouts-phone.png), [payouts](screens/mockups-fleetopslist--payouts.png), [row-menu](screens/mockups-fleetopslist--row-menu.png), [upcoming-phone](screens/mockups-fleetopslist--upcoming-phone.png), [upcoming](screens/mockups-fleetopslist--upcoming.png)

**Fleets: one op:** [attendance-ended](screens/mockups-fleetopsdetail--attendance-ended.png), [attendance-live](screens/mockups-fleetopsdetail--attendance-live.png), [attendance-member](screens/mockups-fleetopsdetail--attendance-member.png), [attendance-phone](screens/mockups-fleetopsdetail--attendance-phone.png), [invite-permission](screens/mockups-fleetopsdetail--invite-permission.png), [not-fleet-boss-phone](screens/mockups-fleetopsdetail--not-fleet-boss-phone.png), [not-fleet-boss](screens/mockups-fleetopsdetail--not-fleet-boss.png), [overview-phone](screens/mockups-fleetopsdetail--overview-phone.png), [overview](screens/mockups-fleetopsdetail--overview.png), [public-check-phone](screens/mockups-fleetopsdetail--public-check-phone.png), [public-check](screens/mockups-fleetopsdetail--public-check.png), [read-permission-phone](screens/mockups-fleetopsdetail--read-permission-phone.png), [read-permission](screens/mockups-fleetopsdetail--read-permission.png), [roster-menu](screens/mockups-fleetopsdetail--roster-menu.png), [sign-ups-no-waitlist](screens/mockups-fleetopsdetail--sign-ups-no-waitlist.png), [sign-ups-phone](screens/mockups-fleetopsdetail--sign-ups-phone.png), [sign-ups](screens/mockups-fleetopsdetail--sign-ups.png), [summary-phone](screens/mockups-fleetopsdetail--summary-phone.png), [summary](screens/mockups-fleetopsdetail--summary.png), [tracking-on-server](screens/mockups-fleetopsdetail--tracking-on-server.png), [tracking-paused-boss-changed](screens/mockups-fleetopsdetail--tracking-paused-boss-changed.png), [tracking-paused-tab-closed](screens/mockups-fleetopsdetail--tracking-paused-tab-closed.png)

**Fleets: stats:** [stats-phone](screens/mockups-fleetopsstats--stats-phone.png), [stats](screens/mockups-fleetopsstats--stats.png)

**Fleets: dialogs:** [create-fifty-fits](screens/mockups-fleetopsdialogs--create-fifty-fits.png), [create-mining](screens/mockups-fleetopsdialogs--create-mining.png), [create-phone](screens/mockups-fleetopsdialogs--create-phone.png), [create](screens/mockups-fleetopsdialogs--create.png), [edit](screens/mockups-fleetopsdialogs--edit.png), [sign-up-phone](screens/mockups-fleetopsdialogs--sign-up-phone.png), [sign-up](screens/mockups-fleetopsdialogs--sign-up.png), [track-phone](screens/mockups-fleetopsdialogs--track-phone.png), [track-server](screens/mockups-fleetopsdialogs--track-server.png), [track-unplanned](screens/mockups-fleetopsdialogs--track-unplanned.png), [track](screens/mockups-fleetopsdialogs--track.png), [x-up-fifty-fits](screens/mockups-fleetopsdialogs--x-up-fifty-fits.png), [x-up-paste](screens/mockups-fleetopsdialogs--x-up-paste.png), [x-up-phone](screens/mockups-fleetopsdialogs--x-up-phone.png), [x-up-saved](screens/mockups-fleetopsdialogs--x-up-saved.png), [x-up](screens/mockups-fleetopsdialogs--x-up.png)

**Public link page:** [signed-in-phone](screens/mockups-fleetopspublic--signed-in-phone.png), [signed-in](screens/mockups-fleetopspublic--signed-in.png), [signed-out-phone](screens/mockups-fleetopspublic--signed-out-phone.png), [signed-out](screens/mockups-fleetopspublic--signed-out.png)

**Rail and More sheet:** [more-sheet-phone](screens/mockups-fleetshellnav--more-sheet-phone.png), [rail](screens/mockups-fleetshellnav--rail.png)

**Fleets icon options:** [icon-options](screens/mockups-fleetshellnavicons--icon-options.png)

**Ctrl+K:** [search-by-title](screens/mockups-fleetshellpalette--search-by-title.png), [search-fleet-phone](screens/mockups-fleetshellpalette--search-fleet-phone.png), [search-fleet](screens/mockups-fleetshellpalette--search-fleet.png)

**Calendar:** [day-ticker-phone](screens/mockups-fleetshellcalendar--day-ticker-phone.png), [kind-filter](screens/mockups-fleetshellcalendar--kind-filter.png), [month](screens/mockups-fleetshellcalendar--month.png)

**Overview and Corp Board:** [corp-board-phone](screens/mockups-fleetshellwidgets--corp-board-phone.png), [corp-board](screens/mockups-fleetshellwidgets--corp-board.png), [overview-empty](screens/mockups-fleetshellwidgets--overview-empty.png), [overview-phone](screens/mockups-fleetshellwidgets--overview-phone.png), [overview](screens/mockups-fleetshellwidgets--overview.png), [sizes-chart](screens/mockups-fleetshellwidgets--sizes-chart.png), [sizes-number](screens/mockups-fleetshellwidgets--sizes-number.png), [sizes-table](screens/mockups-fleetshellwidgets--sizes-table.png)

**Show Info:** [interactions-phone](screens/mockups-fleetshellshowinfo--interactions-phone.png), [interactions](screens/mockups-fleetshellshowinfo--interactions.png), [while-you-are-boss](screens/mockups-fleetshellshowinfo--while-you-are-boss.png)

**Menus, standing and notes:** [calendar-event-dialog](screens/mockups-fleetappmenus--calendar-event-dialog.png), [community-members-phone](screens/mockups-fleetappmenus--community-members-phone.png), [community-members](screens/mockups-fleetappmenus--community-members.png), [contact-notes-phone](screens/mockups-fleetappmenus--contact-notes-phone.png), [contact-notes](screens/mockups-fleetappmenus--contact-notes.png), [corp-members-phone](screens/mockups-fleetappmenus--corp-members-phone.png), [corp-members](screens/mockups-fleetappmenus--corp-members.png), [standing-and-note](screens/mockups-fleetappmenus--standing-and-note.png)

**Community and payout split:** [ops-tab-empty](screens/mockups-fleetappcommunity--ops-tab-empty.png), [ops-tab-phone](screens/mockups-fleetappcommunity--ops-tab-phone.png), [ops-tab](screens/mockups-fleetappcommunity--ops-tab.png), [payout-detail-phone](screens/mockups-fleetappcommunity--payout-detail-phone.png), [payout-detail](screens/mockups-fleetappcommunity--payout-detail.png), [split-payout-phone](screens/mockups-fleetappcommunity--split-payout-phone.png), [split-payout](screens/mockups-fleetappcommunity--split-payout.png)

**SRP:** [detail-not-tracked-phone](screens/mockups-fleetappsrp--detail-not-tracked-phone.png), [detail-not-tracked](screens/mockups-fleetappsrp--detail-not-tracked.png), [detail-on-op](screens/mockups-fleetappsrp--detail-on-op.png), [file-not-tracked-phone](screens/mockups-fleetappsrp--file-not-tracked-phone.png), [file-not-tracked](screens/mockups-fleetappsrp--file-not-tracked.png), [file-on-op-phone](screens/mockups-fleetappsrp--file-on-op-phone.png), [file-on-op](screens/mockups-fleetappsrp--file-on-op.png), [queue-phone](screens/mockups-fleetappsrp--queue-phone.png), [queue](screens/mockups-fleetappsrp--queue.png)

**Alerts:** [feed-phone](screens/mockups-fleetappalerts--feed-phone.png), [feed](screens/mockups-fleetappalerts--feed.png), [settings-phone](screens/mockups-fleetappalerts--settings-phone.png), [settings](screens/mockups-fleetappalerts--settings.png)

**Settings, FAQ, delete data:** [delete-data-phone](screens/mockups-fleetappsettings--delete-data-phone.png), [delete-data](screens/mockups-fleetappsettings--delete-data.png), [faq-phone](screens/mockups-fleetappsettings--faq-phone.png), [faq](screens/mockups-fleetappsettings--faq.png), [permissions-phone](screens/mockups-fleetappsettings--permissions-phone.png), [permissions](screens/mockups-fleetappsettings--permissions.png), [watchlist-phone](screens/mockups-fleetappsettings--watchlist-phone.png), [watchlist](screens/mockups-fleetappsettings--watchlist.png)

## Today and proposed

| Page | Today | Proposed |
|---|---|---|
| Communities | [today](today/pages-communities--list-1440.png) | [Fleet ops tab](screens/mockups-fleetappcommunity--ops-tab.png) |
| SRP, pilot | [today](today/pages-srp--main-1440.png) | [filing with an op](screens/mockups-fleetappsrp--file-on-op.png) |
| SRP, officer queue | [today](today/pages-corpsrpofficer--queue-1440.png) | [queue with flag](screens/mockups-fleetappsrp--queue.png) |
