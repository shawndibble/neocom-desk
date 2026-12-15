# Scope decisions — The server drops a closed fleet op after 30 days

_Recorded 2026-12-13. Provisional, for owner review (plan question 4)._

- **30 days after an op ends the server deletes it with its sign-ups and attendance.** Nothing can read it by then; devices keep their copies.
- **A started op left unread is ended by the server, then deleted like any other.** When it counts as ended is in "An unread fleet op counts as ended after 24 hours". A planned op that never starts stays until deleted.
- **A deleted op leaves an empty marker for 30 days** so other devices drop their copy.
