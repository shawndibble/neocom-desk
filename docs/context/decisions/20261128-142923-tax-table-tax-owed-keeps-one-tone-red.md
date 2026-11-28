# Scope decisions — Tax table Tax owed keeps one tone: red for owed

_Recorded 2026-11-28._

- **In the Mining Tax ledger tables, the Tax owed figure is red (`isk-neg`)
  while it is still owed and the row's own text colour once it is settled
  (Paid, Dismissed, Record only).** History holds only settled rows, so a
  dim tone there marked every figure the same and said nothing the Status
  column doesn't. The row itself carries no status tint either. This
  supersedes `20260915-231054`'s "no status tone anywhere" for the ledger
  tables only, which the 2026-10-04 redesign had already reversed without a
  record: red on an owed figure matches the owed card's total and is the one
  tone that marks something to act on. It rules out re-dimming settled rows
  or their figures. An outstanding entry that owes nothing and a Corp Tax
  Book conflict row stay dim, since those figures are not money owed.
- **The red figure carries no `−`, an exception to DESIGN.md §1's "pair sign
  with colour".** `taxOwed` is never negative, so a sign would be painted on
  (the reason `20260915-231054` gave). The colour is not the only signal: the
  same row's Status pill says Outstanding in words, which is what §1's
  colour-blind rule asks for.
- **A settled figure keeps `font-normal`, so it matches the row's other
  cells,** including the phone card's corner, which is bold by default. Only
  a figure still owed reads heavier. The rule lives in `taxOwedTone`
  (`taxRowFormat.ts`).
