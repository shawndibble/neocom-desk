# 0036 — Server fleet tracking holds a fleet-read token for one op

## Status

Accepted (2026-12-17), with two changes the owner asked for. The fleet permission is an
optional scope on the existing Alerts Grant, not a fourth grant, and the cap is 12 hours.

## Context

Attendance is read by the fleet boss's browser tab (decision
`20261213-015342-fleet-tracking-runs-in-the-boss-tab-server`). A hidden or covered tab
can read late or not at all, so an op has gaps. For a fleet where gaps matter, the boss
should be able to let a server job do the reading.

Only the fleet boss can read membership (`GET /fleets/{fleet_id}/members/`), with
`esi-fleets.read_fleet.v1`. An access token lasts 20 minutes, so reading a whole fleet
needs a refresh token on the server.

## Decision

- **Fleet read is a third optional scope on the Alerts Grant**, beside nearby and mail
  (`esi-fleets.read_fleet.v1`). One grant per Character. A Character with no grant gets
  one that holds only the fleet scope. A Character with a grant keeps every scope it has
  and gains this one, so the sign-in asks for the union. A grant may hold no notifications
  scope; the alerts poller skips it.
- **Asked for per op, at the moment the boss turns server tracking on**, and only when the
  grant lacks the scope. No standing button in Settings.
- **The grant is stored as it is today** (encrypted, server-only, rules deny every client
  access, never logged). A tracking record `fleetTracking/{opId}` names the op, the boss
  Character and the owner hash. It holds no token.
- **Tracking stops** when the op ends or is deleted, when the boss turns it off, when the
  grant is deleted or revoked (Character logged out, Delete all data), when the op's boss
  changes, when ESI says the Character is not the fleet boss or the fleet is gone for three
  reads, and after a hard cap of **12 hours**. The cap and the automatic stop are shown in
  the UI.
- **A grant that holds only the fleet scope is deleted and revoked** when the Character's
  last tracked op stops. A grant that holds other scopes stays; the fleet scope stays on it
  until the Character turns Alerts off, because a scope cannot be removed without a new
  sign-in. The privacy text says so.
- **A scheduled job (`trackFleetOps`) reads each tracked fleet once a minute** and writes
  attendance to `fleetOps/{id}/attendance` with the merge the tab uses
  (`applyReading`, shared through `functions/src/fleetModel.ts`). No existing function runs
  every minute, so it is a new export, listed in `deployedFunctions.test.ts`. An idle run
  reads one collection and exits.
- **A new boss has to start tracking again.**
- **Retention does not change.** Attendance leaves the server 30 days after the op ends.

## Consequences

- No new kind of token. The Alerts Grant gains a scope and may now exist without
  notifications.
- The once-a-minute job costs in proportion to the ops tracked at once.
- The privacy text and "What we store" say this.

## Alternatives

- **Tab only** (today). Attendance has gaps.
- **A separate fleet-only grant.** Rejected by the owner: a Character would hold two
  grants, and a second sign-in would be asked for even when the first could be extended.
