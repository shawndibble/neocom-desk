# Scope decisions — PostHog holds no IP or location because the project discards it and every event skips GeoIP

_Recorded 2026-12-09._

- **The "no IP address" promise rests on PostHog itself, not on the proxy or the SDK.** This corrects `20261209-170549-posthog-events-go-through-a-first-party-cloudflare.md`, which said the Worker's header stripping was enough. PostHog reads the address of the connection that delivers the event. Without the Worker that is the visitor's address. Through the Worker it is a Cloudflare address, which still gets a city looked up. posthog-js's `ip: false` option does nothing in current versions, so it is gone from `src/app/analytics.ts`. The first events, sent before `VITE_POSTHOG_HOST` was set, all stored the visitor's IP, city and ZIP.
- **Two settings keep it out.** The project's "Discard client IP data" (`anonymize_ips`) drops `$ip` before an event is stored. `before_send` sets `$geoip_disable: true` on every event, so ingestion adds no country, city or postal code. Both are needed: discarding the IP still lets GeoIP run first. The Worker stays for its real job, getting past tracker blockers.
