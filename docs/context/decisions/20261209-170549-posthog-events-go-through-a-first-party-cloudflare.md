# Scope decisions — PostHog events go through a first-party Cloudflare Worker

_Recorded 2026-12-09._

- **Browser events reach PostHog through `t.neocomdesk.com`, a Cloudflare Worker (`workers/posthog-proxy`), set by `VITE_POSTHOG_HOST`.** Tracker blockers drop requests to PostHog's own hosts, and EVE players block trackers heavily, so a direct call undercounts. The Worker is a custom domain like `api.neocomdesk.com`, not a path on the site (a Pages Function would collide with the Firebase `functions/` folder).
- **The Worker forwards only the capture paths and strips everything but four headers.** No cookie, referrer, origin, caller address or `x-forwarded-for` reaches PostHog, so the "no IP address" promise on the privacy page holds; PostHog has no country or city either. A path it does not list is a 404, so it cannot be used as an open relay. It has no rate limit, as PostHog's own ingest has none; a flood of junk events is a risk accepted with the public project key.
- **Cloud Functions do not use it.** They are not behind a blocker and send straight to PostHog; `POSTHOG_HOST` stays unset unless the region changes.
