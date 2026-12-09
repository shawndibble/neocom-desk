# PostHog proxy Worker

Sends the app's usage events to PostHog through our own address,
`https://t.neocomdesk.com`, instead of `us.i.posthog.com`. Tracker blockers (common
among EVE players) drop requests to PostHog's own hosts, so without this a large share
of events never arrive.

It serves only PostHog's capture paths (`/e/`, `/i/v0/e/`, `/batch/`, `/capture/`),
`GET` and `POST`, bodies up to 256 KB, and answers the CORS preflight for the app's own
origins. Everything it forwards is rebuilt from four headers (`content-type`,
`content-encoding`, `accept`, `user-agent`): no cookie, referrer, origin, caller address
or `x-forwarded-for` reaches PostHog. PostHog still sees a Cloudflare address, so the
"no IP address" promise rests on PostHog: the project's "Discard client IP data" setting
drops `$ip`, and the app sets `$geoip_disable` on every event so no country or city is added.

## Setup (Shawn)

```
cd workers/posthog-proxy
npx wrangler@4 deploy
```

`wrangler deploy` creates the `t.neocomdesk.com` DNS record and certificate (a custom
domain in `wrangler.toml`; Cloudflare manages the zone). No secret is needed: the
PostHog project key travels in each event, as it does without the proxy.

Then point the app at it: set the GitHub repo variable `VITE_POSTHOG_HOST` to
`https://t.neocomdesk.com` and redeploy the site (push to `develop` for dev, promote to
`main` for production). Leave `POSTHOG_HOST` in `functions/.env` unset: the Cloud
Functions are not behind a blocker and call PostHog directly.

## Check it

```
curl -i -X POST 'https://t.neocomdesk.com/e/' -H 'Content-Type: application/json' -d '{}'
```

answers PostHog's own reply (a `400` for an empty body is fine; a `404` from this Worker
means the path is not on the list). In the browser, the Network tab shows requests to
`t.neocomdesk.com/e/` and none to `us.i.posthog.com`; the events appear in PostHog's
Live events view.

## Change the allowed origins or region

Edit `ALLOWED_ORIGINS` or `UPSTREAM_HOST` in `posthogProxy.mjs` (for the EU region use
`eu.i.posthog.com`), then `npx wrangler@4 deploy`.
