# Scope decisions — PostHog replaces Firebase Analytics, anonymous, with typed feature events

_Recorded 2026-12-09._

- **PostHog replaces Firebase Analytics (GA4); the two never run together.** The goal is to see which pages and features are used and which are not, and GA4 reports only page views. Supersedes 20260910 (GA4 via Firebase). The device-local switch of 20261015 still governs it: off means PostHog is never loaded.
- **Events are anonymous and carry no game data.** `person_profiles: 'never'`, no IP, no referrer, no campaign keys; autocapture, session replay, surveys, feature flags and exception capture are off (Sentry owns errors). A `before_send` pins the address to the route pattern, so a Share Link id or query never leaves the device. Replay stays off because it would record characters, wallets and ISK on screen.
- **Feature events are a typed vocabulary in `src/app/featureEvents.ts`.** A name and its enum-like properties are added there first, so a typo is a compile error and no event can carry a character, corporation or ISK value. Sent through `trackFeature`, the one function beside `trackPageView` that talks to the SDK.
- **Grant opt-ins are tracked by outcome only, at the SSO callback.** The redirect to SSO unloads the page before a deferred send could flush, so a "started" event would be lost; the funnel is the settings page view against the outcome.
- **The host is configurable (`VITE_POSTHOG_HOST`) so a first-party proxy can be added later** to get past tracker blockers. Not built here: it needs a Cloudflare deploy by the maintainer.
