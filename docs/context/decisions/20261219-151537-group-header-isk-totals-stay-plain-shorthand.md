# Scope decisions — Group header ISK totals stay plain shorthand

_Recorded 2026-12-19._

- **A collapsible group header's ISK total is plain shorthand with the exact figure as visually hidden text.** The header is a button, so a focusable `IskAmount` would nest one control inside another. Rules out: a tooltip or tab stop on those totals. Such a file is listed in `src/lib/iskCompactRatchet.test.ts`.
