# Fitting preview Worker

Gives a shared-fitting link (`/ships/fittings/edit?f=<code>`) a link-preview card
and an HTTP 200. The static site answers that path with its 404 page (the SPA
fallback), and a preview bot takes a 404 as "no page".

It runs only on that path, on `neocomdesk.com` and `dev.neocomdesk.com`, and
passes every other request through. It fetches the page from the origin, forces
status 200, and, when the code decodes to a hull, rewrites the head tags to the
hull name and its public render. It reads the hull id from the code in the URL and
the name from public ESI (cached a day). No Firestore read. An invalid code, or an
ESI failure, leaves the generic card from `index.html`.

`/s/*` share links are not routed here: they get the generic card.

## Setup (Shawn)

```
cd workers/fitting-preview
npx wrangler@4 deploy
```

The routes in `wrangler.toml` need the `neocomdesk.com` zone on Cloudflare (it is
proxied). Check one link with a preview bot or `curl -A Discordbot -i '<link>'`.
