# 0036 — Server fleet tracking holds a fleet-read token for one op

## Status

Proposed (2026-12-13). Nothing here is built. It needs the owner's approval first,
because CLAUDE.md names the only refresh tokens that may leave the device.

## Context

Attendance is read by the fleet boss's browser tab (decision
`20261213-015342-fleet-tracking-runs-in-the-boss-tab-server`). A hidden or covered tab
can read late or not at all, so an op has gaps. For a fleet where gaps matter, the boss
should be able to let a server job do the reading.

Only the fleet boss can read membership (`GET /fleets/{fleet_id}/members/`), with
`esi-fleets.read_fleet.v1`. An access token lasts 20 minutes, so reading a whole fleet
needs a refresh token on the server.

## Decision (proposed)

- **A third narrow grant, fleet read only.** Its scope list is exactly
  `esi-fleets.read_fleet.v1`. A token that carries any other scope is refused. It is
  joined to the named exceptions in CLAUDE.md: the Alerts Grant (ADR 0020), the Corp Tax
  Book sync grant (ADR 0025) and the feeder's mining-only grant.
- **Asked for per op, at the moment the boss turns server tracking on.** No standing
  Grant button in Settings or Permissions.
- **Stored like the Alerts Grant.** Encrypted at rest, server-only documents, rules deny
  every client read and write, never logged. It is bound to one op id, one Character and
  its owner hash.
- **Deleted as soon as it is not needed**, and revoked at SSO: when the op ends or is
  cancelled or deleted, when the boss turns server tracking off, when the Character is
  logged out, on Delete all data, when the owner hash changes, when ESI says the
  Character is no longer fleet boss, and after a hard cap of 24 hours in any case.
- **A scheduled job reads each tracked fleet once a minute** and writes attendance to
  `fleetOps/{id}/attendance` with the same merge rules the tab uses. It honours ESI's
  cache time, `X-Ratelimit-*` and `Retry-After`. It reuses an existing scheduled function
  only if one already runs every minute; otherwise it is a new export, listed in
  `deployedFunctions.test.ts`.
- **A new boss has to start tracking again.** The server cannot read a fleet whose boss
  is someone else.
- **Retention does not change.** Attendance leaves the server 30 days after the op ends.

## Consequences

- One more kind of refresh token on the server, with a short life and one scope.
- A once-a-minute job has a cost that grows with the number of ops tracked at once.
- The app's privacy text and "What we store" must say this before it ships.

## Alternatives

- **Tab only** (today). No token leaves the device; attendance has gaps.
- **Reuse the Alerts Grant.** Rejected: it would widen a standing, notifications-only
  grant to every user who wants alerts.
