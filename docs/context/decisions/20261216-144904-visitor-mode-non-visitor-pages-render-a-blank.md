# Scope decisions — Visitor mode: non-visitor pages render a blank shell with a login card (issue #7541)

_Recorded 2026-12-16 · issue #7541._

- **A Visitor on a page that is not visitor-open sees the shell with a blank body, not `/login`.** The page header, its tabs and a "Log in" card stay; `/` and `/login` remain the landing page. Supersedes the redirect-to-`/login` clause of `20261215-203702`. Shawn, 2026-12-16: the landing page is marketing, not a place to bounce a page request to.
- **Pages open to a Visitor at tab level.** `/mining/survey` and `/wallet/lp-store` open through `VISITOR_OPEN_PREFIXES`, so the rest of Mining and Wallet keep their scope requirements. `/help` and `/settings` are visitor routes.
- **A Visitor is a count of zero Characters, nothing more.** A stale active id no longer makes the visitor route and the signed-in branches disagree.
- **Palette and shortcuts are not visitor-locked.** The blank page is the safety net, so a pick lands on a titled page asking for login instead of bouncing.
- **Settings hides its Character-bound sections from a Visitor.** Notifications, Characters, Corporation and Permissions leave the nav, and their URLs redirect to Display.
- **Left for later.** Extending `adoptVisitorBuilds` to PI goals and group expansion state, the Wallet transactions tab, the Fleets "New" button and the `?? 0` fallbacks, none of which a Visitor can reach now.
