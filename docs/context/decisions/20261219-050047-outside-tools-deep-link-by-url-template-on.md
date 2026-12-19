# Scope decisions — Outside tools deep-link by URL template on existing routes

_Recorded 2026-12-19._

- **A link built by an outside tool (a stream chat bot, an overlay) is a URL template on a route that already opens for a Visitor, never a new page or a stored Share Link.** Killmails, items, pilots, corporations, alliances, skills and places use the `?info=` layer, carried through the `/` redirect; fits use `/share/fitting?fit=<fit text>` (EFT, ship DNA or a killmail URL), which turns into a Fitting Share Code; market and industry use their existing `?type=` and `?product=` parameters. Nothing is written to Firestore, so a bot can link thousands of items without minting a document each. Rules out a dedicated `/killmail/:id` or `/item/:id` page while the `?info=` dialogs cover them. Templates: `docs/features/deep-links.md`.
