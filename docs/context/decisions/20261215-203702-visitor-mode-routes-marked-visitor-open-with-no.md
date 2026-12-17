# Scope decisions — Visitor mode: routes marked visitor open with no Character (issue #7513)

_Recorded 2026-12-15 · issue #7513._

- **A route marked `visitor` in `ROUTE_REQUIREMENTS` opens with no Character.** Supersedes the "every real route requires a Character" bullet of `20261203-224018`; the share routes stay as they are. Shawn, 2026-12-15: lower the wall between seeing a video and trying the app. Every unmarked route keeps the redirect to `/login` and the return to the page.
- **Sign-in still asks for every permission up front.** Visitor mode adds no per-page permission prompts. A page asks a Visitor to sign in with the shared "Sign in to see yours" card, never for one scope.
- **No per-Character loop runs in Visitor mode.** Sync, alerts, notifications, fleet tracking and the other pollers wait for a Character.
- **Pageviews from Visitor mode carry `visitor: true`.** Nothing else is new in analytics.
