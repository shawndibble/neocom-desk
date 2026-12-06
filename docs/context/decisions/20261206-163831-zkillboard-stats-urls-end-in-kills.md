# Scope decisions — zKillboard stats URLs end in /kills/

_Recorded 2026-12-06._

- **Every `https://zkillboard.com/api/stats/<entity>/<id>` request is sent as `.../<entity>/<id>/kills/`.** zKillboard now answers the bare form with an empty `200` (`text/html`, no body), so every stats read failed to parse and the place-info Danger and When it's active sections, and pilot, corporation and alliance stats, showed unavailable. The `/kills/` form returns the full stats JSON (`type`, `activepvp`, `soloRatio`, `avgGangSize`, `activity`, `months`) with `access-control-allow-origin: *`. Requesting it directly avoids the 302 from the slashed form, whose redirect carries no CORS header. It supersedes `20261206-091028-zkillboard-stats-urls-carry-no-trailing-slash.md`, and the slashed form cited in `20261206-003826-place-info-solar-system-view-reads-live-activity.md`.
