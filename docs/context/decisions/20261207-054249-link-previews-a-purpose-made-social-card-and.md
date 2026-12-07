# Scope decisions — Link previews: a purpose-made social card and an accent embed stripe

_Recorded 2026-12-07._

- **The generic card image is a purpose-made 1200x630 card, `public/social/neocom-desk-card.jpg`.** Supersedes the promo-poster bullet of `20261203-220715-link-previews-static-tags-plus-a-fitting-path.md`. It is rendered from `scripts/social-card/card.html` with `npm run social-card`; changing the card's copy means re-rendering and committing the JPG. JPEG, not WebP, so every scraper can read it.
- **`og:description` leads with the differentiators** (market by jumps, route rules everywhere, fit fixes, paste anything). `name="description"` keeps the whole-app feature list for search results.
- **`theme-color` ships the accent `#57c7f4` in the static HTML, and `#theme-color-boot` sets it back to `#0d1117` before the first paint.** Discord colours its embed stripe from that tag and runs no scripts; browsers run the script, so their chrome keeps matching the manifest's `theme_color`. The fitting-path Worker leaves the tag alone, so fit cards get the same stripe. Rules out a second, media-scoped `theme-color` tag, since which tag a scraper picks is not specified.
