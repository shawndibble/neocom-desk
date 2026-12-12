# Scope decisions — An owed figure under an owe label carries no minus

_Recorded 2026-12-11._

- **An owed amount shown beside a label that already says owe carries no
  `−`: the owed card's "You owe" total and the Payee ledger's "Owes" chip.**
  "You owe −6,617,444 ISK" read as a double negative. Both figures are sums
  of positive owed values, so the sign was painted on, the reason
  `20261128-142923` gave for the ledger tables' Tax owed column. They keep
  their red tone. This is a further exception to DESIGN.md §1's "pair sign
  with colour": the adjacent label says owe in words, which is the
  colour-blind signal §1 asks for. Signed figures with no owe label, such as
  each Payee card's balance and the ledger's running-balance cells, keep
  their `−`.
