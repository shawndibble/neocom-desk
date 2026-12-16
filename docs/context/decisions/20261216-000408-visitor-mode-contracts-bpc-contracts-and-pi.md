# Scope decisions — Visitor mode: Contracts, BPC contracts and PI (issue #7518)

_Recorded 2026-12-16 · issue #7518._

- **A Visitor's starting system defaults to Jita.** `useCurrentSystem` falls back to Jita for a Visitor with no pick, not saved. A pick still wins, and a Character's real location wins once one exists.
- **`/bpc-contracts` renders the BPC Sourcing panel for a Visitor.** A signed-in pilot still gets the redirect to Industry's Sourcing tab. Industry itself stays Character-only here.
- **PI plans for a Visitor use owner id -1 at the loader edge.** Snapshot and skill loaders return empty colonies and unknown skills for -1, never an authed request. Colonies show the log-in card. Find best uses the Visitor's start system as its origin.
- **Public snapshots load with no Character.** `useRouteSnapshot` takes `anonymous: true` and runs the loader under the shared cache id; contract search and BPC sourcing use it.
