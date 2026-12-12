# Scope decisions — Block spinners write their label by default (issue #7374)

_Recorded 2026-12-12 · issue #7374._

- **A `Spinner` with `block="page"` or `block="panel"` writes its label beside the arc by default (owner pick A, 2026-12-12).** A bare arc can't tell a player whether the view is still loading or broken; loading means spinner plus words. `showLabel={false}` opts a block spinner out where words would be wrong. Inline spinners (a `Button loading`, chip-row refresh arcs beside a `DataAgeBadge`) stay bare, and so does a table cell waiting on its value (plain dim text, §6a), which is why Fit Variations' phone change box keeps its "Loading" text rather than an arc per row.
- **`spinnerLabelRatchet.test.ts` lists the files that still have a bare non-block `<Spinner>`.** A new one fails the test; the list only shrinks. No sweep is wanted: only the sites the ticket named, and the bare spinners beside them in the same files, were converted.
