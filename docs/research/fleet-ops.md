# Fleet ops: research

Gathered 2026-12-12. "Unverified" means no source was found.

Short source keys used below:

- **[spec]** https://esi.evetech.net/meta/openapi.json (fetched with `X-Compatibility-Date: 2026-12-01`)
- **[rl]** https://developers.eveonline.com/docs/services/esi/rate-limiting/
- **[bp]** https://developers.eveonline.com/docs/services/esi/best-practices/
- **[lic]** https://developers.eveonline.com/license-agreement
- **[fo]** https://github.com/yilifaer/aa-Fleet-ops (README, `docs/configuration.md`, `fleetops/`)
- **[afat]** https://github.com/ppfeufer/allianceauth-afat (README, `afat/tasks.py`, `afat/views/fatlinks.py`)
- **[tdf]** https://github.com/the-ditanian-fleet/waitlist (`backend/src/`)
- **[caps]** https://capsuleers.app/tools/fleet and https://developers.eveonline.com/docs/community/capsuleers-app/
- **[es81]** https://github.com/natemsz/evesynapse/pull/81 and **[es142]** https://github.com/natemsz/evesynapse/pull/142

## 1. ESI fleet endpoints

Read scope is `esi-fleets.read_fleet.v1`, write scope `esi-fleets.write_fleet.v1`. All are rate group `fleet`: 1800 tokens per 15 min [spec]. The bucket is per application and character; 2xx costs 2 tokens, 3xx 1, 4xx 5, 5xx 0 [rl]. So about 900 successful calls per 15 min per FC.

| Method and path                                      | Scope | Cache | Who may call                                                                             |
| ---------------------------------------------------- | ----- | ----- | ---------------------------------------------------------------------------------------- |
| GET `/characters/{character_id}/fleet`               | read  | 60 s  | the character itself: returns `fleet_id`, `fleet_boss_id`, `role`, `wing_id`, `squad_id` |
| GET `/fleets/{fleet_id}`                             | read  | 5 s   | `motd`, `is_free_move`, `is_registered`, `is_voice_enabled`; caller rule unverified      |
| GET `/fleets/{fleet_id}/members`                     | read  | 5 s   | fleet boss only                                                                          |
| GET `/fleets/{fleet_id}/wings`                       | read  | 5 s   | caller rule unverified                                                                   |
| PUT `/fleets/{fleet_id}`                             | write | none  | boss presumed; unverified                                                                |
| POST `/fleets/{fleet_id}/members`                    | write | none  | as above                                                                                 |
| PUT, DELETE `/fleets/{fleet_id}/members/{member_id}` | write | none  | as above (move, kick)                                                                    |
| POST `/fleets/{fleet_id}/wings`                      | write | none  | as above                                                                                 |
| PUT, DELETE `/fleets/{fleet_id}/wings/{wing_id}`     | write | none  | as above                                                                                 |
| POST `/fleets/{fleet_id}/wings/{wing_id}/squads`     | write | none  | as above                                                                                 |
| PUT, DELETE `/fleets/{fleet_id}/squads/{squad_id}`   | write | none  | as above                                                                                 |

- All rows from [spec].
- Boss-only membership: confirmed by the requester; also stated by [caps], [es81]. A CCP primary source is unverified. The boss can sit in any position, and a fleet commander who is not boss is refused [fo].
- Member rows carry `character_id`, `join_time`, `role`, `role_name`, `ship_type_id`, `solar_system_id`, `station_id?`, `squad_id`, `wing_id`, `takes_fleet_warp` [spec]. There is no leave time.
- Polling ahead of the cache "can get you banned from ESI" [bp].
- `src/esi/registry.ts` has no fleet endpoints today.

## 2. Invites and writes

**Body** of POST `/fleets/{fleet_id}/members` [spec]:

- `character_id` (required), `role` (required: `fleet_commander`, `wing_commander`, `squad_commander`, `squad_member`), `wing_id`, `squad_id`.
- Fleet commander: neither id. Wing commander: `wing_id` only. Squad commander: both. Squad member: both or neither; with neither, any squad with room.
- Success is 204 "Fleet invitation sent".

**Errors.** The spec documents only a `default` error (`error`, `status`, `details`) [spec]. Specific codes and messages are unverified.

**Preconditions**

- CSPA: "If a character has a CSPA charge set it is not possible to invite them to the fleet using ESI" [spec]. Incursion pilots are told to set it to 0 (https://wiki.eveuniversity.org/Incursions_checklist).
- The charge can be checked first: POST `/characters/{character_id}/cspa`, up to 100 targets, scope `esi-characters.read_contacts.v1`, returns the cost [spec]. Whether contact standing makes it 0 for the invite path is unverified.
- Offline target: behaviour unverified. GET `/characters/{character_id}/online` needs the target's own `esi-location.read_online.v1` [spec].
- Target already in this or another fleet: behaviour unverified.
- Acceptance: the pilot still has to accept in game; FleetOps lists the invite as pending until they join or for two minutes (`fleetops/services/fleet_invites.py` in [fo]). The two minutes is FleetOps's choice; the real in-game expiry is unverified.
- Fleet size maximum is 256 (https://wiki.eveuniversity.org/Fleet_interface).

**What writes can change** [spec]

- MOTD ("CCP flavoured HTML") and free move.
- Wings and squads: create, rename (name up to 10 characters), delete (only when empty).
- Members: invite, move, change role, kick.
- Not available: creating a fleet, passing boss, voice or registration settings. No join-request call either; the request is still open (https://github.com/esi/esi-issues/issues/897).

Contacts (compatibility date 2026-11-01 spec, https://esi.evetech.net/meta/openapi.json): a character's own contacts can be added, edited and removed (POST, PUT, DELETE `/characters/{id}/contacts`, scope `esi-characters.write_contacts.v1`: standing, labels, watched). Corporation and alliance contacts are read only. No endpoint carries a contact note.

## 3. Calendar

ESI **cannot create, edit or delete events**. The only calendar write is the response [spec].

| Endpoint                                | Returns                                                                                                  | Scope (`esi-calendar.`)      | Cache |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------- | ----- |
| GET `/characters/{id}/calendar`         | 50 summaries from now or `from_event`: `event_id`, `event_date`, `title`, `importance`, `event_response` | `read_calendar_events.v1`    | 5 s   |
| GET `.../calendar/{event_id}`           | `date`, `duration`, `title`, `text`, `owner_id`, `owner_name`, `owner_type`, `importance`, `response`    | `read_calendar_events.v1`    | 5 s   |
| PUT `.../calendar/{event_id}`           | 204; body `response` = `accepted`, `declined` or `tentative`                                             | `respond_calendar_events.v1` | n/a   |
| GET `.../calendar/{event_id}/attendees` | `[{character_id, event_response}]`                                                                       | `read_calendar_events.v1`    | 600 s |

- Rate group `char-social`, 600 tokens per 15 min [spec].
- The list, detail and response endpoints are already registered in `src/esi/registry.ts`; no attendees entry was found there.
- Players create events in the client, for personal, corp or alliance audiences (https://wiki.eveuniversity.org/EVE_University_Calendar). The exact corp roles needed are unverified.

## 4. Can a background tab poll once a minute?

**Usually, not reliably.**

| Behaviour                                                                                   | Effect on a 60 s poll                                                                                                                                                                                                              | Source                                                               |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Chrome intensive throttling: hidden over 5 min, chained timers (5+), silent 30 s, no WebRTC | wake-ups aligned to once a minute; a tick can slip up to about a minute                                                                                                                                                            | https://developer.chrome.com/blog/timer-throttling-in-chrome-88      |
| Chrome 133+ freezing: Energy Saver on, hidden and silent 5 min, and CPU-intensive           | stops entirely; a light poller should not qualify (inference; "CPU-intensive" is undefined). Excluded from this freezing only: a group that "holds a Web Lock or an IndexedDB connection that blocks operations outside the group" | https://developer.chrome.com/blog/freezing-on-energy-saver           |
| Chrome frozen or discarded in general                                                       | no JavaScript runs; discard needs a reload, visible as `document.wasDiscarded`                                                                                                                                                     | https://developer.chrome.com/docs/web-platform/page-lifecycle-api    |
| Chrome Memory Saver                                                                         | deactivates unused tabs; the user can add the site to "always keep active"                                                                                                                                                         | https://support.google.com/chrome/answer/12929150                    |
| Firefox desktop                                                                             | 1 s minimum in inactive tabs: fine                                                                                                                                                                                                 | https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout   |
| Firefox Android                                                                             | 15 min minimum, may unload                                                                                                                                                                                                         | same                                                                 |
| Firefox 93+ low memory                                                                      | may unload tabs                                                                                                                                                                                                                    | https://hacks.mozilla.org/2021/10/tab-unloading-in-firefox-93/       |
| Safari macOS                                                                                | timers throttled under App Nap; delay amount unverified                                                                                                                                                                            | https://webkit.org/blog/8970/how-web-content-can-affect-power-usage/ |
| Safari iOS                                                                                  | background tabs "completely suspended when possible"                                                                                                                                                                               | same                                                                 |

- Computer sleep stops every tab's polling: unverified from a primary source, but assume it.
- Whether a Web Worker timer avoids Chrome's throttling is unverified.
- Gap handling in FleetOps: time between two good polls counts for pilots present at both; a rejoin between polls is counted from `join_time` [fo]. A server poller still cannot see anyone who joined and left inside a gap.

## 5. Verifying corporation and alliance

- POST `/characters/affiliation`: public, 1 to 1000 unique ids, returns `corporation_id`, `alliance_id?`, `faction_id?`. Cached **3600 s**. No `x-rate-limit` block [spec], so the legacy error limit applies (100 non-2xx/3xx per minute, then 420) [rl].
- GET `/characters/{character_id}` also has these but is cached 86400 s [spec]; do not gate on it.
- A character id proves nothing about who is asking. The server must first verify the caller's EVE access token (`functions/src/verifyEveToken.ts`), then look up affiliation.
- The repo already has a batched lookup with its own 5 min cache: `esiAffiliations` in `functions/src/sharedPopsEsi.ts`.
- A corp change can therefore take about an hour to show.

## 6. Existing tools

| Tool                            | Features                                                                                                                                                                     | Waitlist and sign-up                                                                              | Attendance / PAP credit                                                                                                                                                         | Consent and data                                                                                                                                                                                      |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AllianceAuth AFAT [afat]        | FAT links, fleet types, ship overview, stats, manual add, logs                                                                                                               | none                                                                                              | ESI link: server polls the FC's fleet every minute, one FAT per character seen. Click link: pilot must be online; location and ship read                                        | FC grants `read_fleet`; clickers grant location, ship, online. ESI link records members who did nothing                                                                                               |
| FleetOps (yilifaer, beta) [fo]  | start fleet, Discord ping, MOTD templates, live tree, drag moves, invites, kick, stats, FC points, SRP                                                                       | no waitlist; scheduled "pre ping", invites from the web                                           | polls every 60 s (min 30); PAP at fleet close by minimum time, or by PAP link; per-player cap; manual PAP needs approval                                                        | FC grants read and write; PAP link pilots grant location scopes. Stores every pilot seen, "also for people without an Alliance Auth account"; retention at least 365 days; no per-person erase button |
| Ditanian waitlist [tdf]         | waitlist, fit and skill checks, badges, bans, invites                                                                                                                        | pilot "x-ups" with fits; FC approves and invites into a mapped squad; entry removed once in fleet | time in fleet per character and hull, counted only with 8+ members (example config); 6 s loop                                                                                   | all pilots grant skills and implants; FC adds fleet read and write, open window, search. Explicit consent screen: unverified                                                                          |
| Capsuleers.app Fleet Ops [caps] | live board, doctrine compliance, structure templates, MOTD, reports with kills and losses                                                                                    | shareable join link; eligibility judged at queue time                                             | tracker records who was in fleet and hull every minute; closes after two missed reads. PAP: not mentioned                                                                       | FC grants read and write; tokens held server-side; participation visible to members only. Retention: none stated                                                                                      |
| SeAT plugins                    | `mackenziexD/seat-fleet-activity-tracker`: FC starts tracking. `kasperfm/seat-fleetparticipation`: says "don't use it". `zenobio93/seat-fat`: title only (all on github.com) | none described                                                                                    | first: job every minute reads the fleet                                                                                                                                         | FC grants `read_fleet`; pilot consent not described                                                                                                                                                   |
| EveSynapse [es81] [es142]       | ops, sign-ups, attendance, SRP                                                                                                                                               | per-character sign-up: coming, maybe or not, with ship and role; own corp only                    | everyone the FC's fleet showed, signed up or not; manager can hand-tick sign-ups; fleet report wins. SRP allows a loss inside the op window without attendance and flags it red | commander grants fleet access; no notice to other pilots described                                                                                                                                    |

**FC and pilot complaints**

- From a blog on PAP links (https://tagn.wordpress.com/2019/01/18/pap-link-economy/): constant requests to repost the link; links shared with pilots not in fleet; docked pilots not registering; outsiders landing on the roster; members feeling checked up on; having to trust the FC pressed the button.
- AFAT adds manual add and link re-open for missed clicks [afat].
- Complaints specific to ESI waitlists or invite tools: none found (unverified).

## 7. CCP terms

- [lic] §2.3(c): no Application may be used "as a means of tracking Player information or Player activity **without the express knowledge and consent of such Player**".
- [lic] §9.5: the developer "will make all notifications and obtain all authorizations to ensure that it complies with applicable privacy and data protection laws".
- [lic] §4.1: no fee for a player's access to or use of the Application.
- [lic] §2 (after §2.3): CCP may limit use to what it deems reasonable, and may disable access for violations of §2.3.
- [lic] §6.6 to 6.8: on termination, stop using CCP tools and return or destroy materials.
- No clause on retention periods for player data was found.
- Third Party Policies page (support.eveonline.com) returned 403: unverified.
- Owner's reading (2026-12-12): CCP serves fleet membership to the boss through ESI for this use, and existing tools record whole fleets, so attendance needs no per-pilot opt-in. No CCP statement either way was found.

## 8. Implications for our design

1. **Who polls is the first decision.** Refresh tokens stay in Dexie except under named grants (`CLAUDE.md`, `docs/adr/0020`, `docs/adr/0025`). Either a new narrow fleet grant with its own ADR lets a server poll, or the FC's tab polls and the design accepts and shows gaps.
2. **If the tab polls:** show "last read N s ago", back-fill from `join_time`, detect `wasDiscarded`, ask the FC to add the site to Memory Saver's always-keep-active list, and never promise complete attendance.
3. **Attendance records every pilot the fleet read returns** (owner decision, no opt-in). Still tell pilots on the op page that attendance is tracked. A pilot checking in with their own token via `/characters/{id}/fleet` remains a fallback for when the boss is not tracking.
4. **Ops live in our store.** The in-game calendar can only be mirrored and RSVP'd, matched by hand or by title and time.
5. **Invites are best effort.** Pre-check CSPA (extra scope), show "sent" and not "joined", confirm from the next member read, and offer a copyable fallback.
6. **Sign-up and waitlist** need no ESI fleet scope for the pilot; only fit or skill checks or check-in do.
7. **Corp and alliance gates** are checked server-side: verified token, then `esiAffiliations`. Expect up to an hour of lag.
8. **Store little:** character, op, first and last seen, hull if needed; a stated retention period. The owner decided against per-person delete: see the decision on who owns fleet op data.
9. **Keep it free** (§4.1).
10. **Naming:** `GLOSSARY.md` has no term for op, attendance or waitlist yet. "Fleet Payout" already uses "boss" for a Community owner, so say "fleet boss" for the in-game role.
