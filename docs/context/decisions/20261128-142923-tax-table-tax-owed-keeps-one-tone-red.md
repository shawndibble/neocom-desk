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
