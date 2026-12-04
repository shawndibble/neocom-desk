# Scope decisions — Link previews: static tags plus a fitting-path Worker (issue #6975)

_Recorded 2026-12-03 · issue #6975._

- **Cards use the hull name and public hull render only.** The fitting name is user text and stays off the card. Rules out per-fit text, and any Firestore read for a card.
- **The Worker routes only `/ships/fittings/edit*` on the apex and dev domains.** It forces HTTP 200 there (the origin answers that path with its SPA 404 page). `/s/*` links keep the generic card from `index.html`. Rules out a new subdomain.
- **The hull name comes from public ESI, cached a day, with the hull id read from the code.** An ESI failure or an invalid code leaves the generic card.
- **The generic card image is the existing 1280x720 promo poster.** A purpose-made 1200x630 card image is left for a later change.
