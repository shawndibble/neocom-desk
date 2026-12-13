# Scope decisions — The server drops a closed fleet op after 30 days

_Recorded 2026-12-13. Provisional, for owner review (plan question 4)._

- **30 days after an op ends or is cancelled the server deletes it with its sign-ups and attendance.** Nothing can read it by then; devices keep their copies.
- **A never-ended op loses its attendance 30 days after the last reading.** The op itself and a planned op that never starts stay until deleted.
- **A deleted op leaves an empty marker for 30 days** so other devices drop their copy.
