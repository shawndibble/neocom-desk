# Scope decisions — Destination tracking survives reloads and expires after six hours

_Recorded 2026-12-05._

- **The "has a destination" record is kept in localStorage and trusted for six hours.** This amends the Add-waypoint decision, whose record lived in memory for the session: a reload hid Add while the game still had the route, and the only way back was Set, which wipes it. ESI still cannot read the route, so the record stays a guess; a time window is the only signal that it has gone stale (arrival, or the route cleared in game). Six hours is a deliberate rough bound on a single autopilot trip, not a measured one. Removing or logging out a character still clears it at once.
- **Rejected: always show Add.** It would offer to extend a route that does not exist, which is the double-item confusion the original change removed.
