# Scope decisions — A pop start link assigns its Survey to the pop without asking

_Recorded 2026-12-12._

- **A first scan pasted on a `pop=` start link is assigned to that pop with no prompt.** The link is sent with `onlyIfUnlinked` as a Character that can see the pop, and the Survey page asks nothing while it runs or after it works. A failed send falls back to the usual "Is this scan from" prompt.
- **A pop that already has a scan is never replaced silently.** The Survey page asks first, with **Dismiss** as the highlighted action and **Assign** beside it. Supersedes "A start link ... still replace[s], newest wins" in `20261126-232252` and `20261118-144227` for the start link only; an officer's `linkSurvey` still replaces.
