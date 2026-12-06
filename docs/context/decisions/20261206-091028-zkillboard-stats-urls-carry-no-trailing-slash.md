# Scope decisions — zKillboard stats URLs carry no trailing slash

_Recorded 2026-12-06._

- **Every `https://zkillboard.com/api/stats/<entity>/<id>` request is sent without a trailing slash.** zKillboard answers the slashed form with a 302 to `.../kills/` that carries no `access-control-allow-origin`, so the browser blocks the redirect; the slashless form returns 200 with CORS open. A trailing slash on a stats URL is a defect. It supersedes the slashed form cited in `20261206-003826-place-info-solar-system-view-reads-live-activity.md`.
