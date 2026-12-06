# Scope decisions — Swap for a variation is a ranked table with tick-to-compare

_Recorded 2026-12-06._

- **The module dialog's Swap for a variation is a table of deltas against the
  fitted module, not whole-fit absolutes.** Stat columns are only the stats at
  least two visible variants change, ranked by how many change them, at most
  four; every other change folds into one "N more" cell on that row. A one-off
  change (Polarized's eleven resist drops) therefore never widens the table.
  A dash means no change, and the old "N stats change" line is gone.
- **Removing a row is a view filter, not an edit.** The × on a row and Keep only
  ticked hide variants for this open dialog only (nothing is saved, Show all
  restores them), and the columns recompute from what is left, so a list of 40+
  variants can be narrowed down step by step.
- **Tick up to four rows, then Compare.** The compare view puts the fitted
  module and the ticked variants side by side: the item's own attributes that
  differ (loaded like the Market compare, `useCompareAttributes`) first, then
  the whole-fit stat deltas. Compare here follows the 2026-09-02 decision's
  naming: it is a button opening a comparison of a chosen set, unrelated to the
  Compare Set drawer. Own attributes carry no better/worse colour (the SDE has
  no direction, same decision); fit stats do, from `fittingStatFields.ts`.
- **A row click still swaps the variant in.** Ticking, removing and the N more
  button are separate controls, so the existing gesture is unchanged.
- **The action bar is the dialog's footer, and the table header is sticky on a
  phone only.** Keep only ticked and Compare (n) appear in the `Modal` footer
  once a row is ticked (DESIGN.md §6c Bulk selection). `DataTable` pins its
  header on a phone only; making it pin on desktop is a `DataTable` change, not
  part of this panel.
