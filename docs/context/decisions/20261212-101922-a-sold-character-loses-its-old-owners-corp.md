# Scope decisions — A sold Character loses its old owner's Corp Tax Book reads at sign-in (issue #7376)

_Recorded 2026-12-12 · issue #7376._

- **The check runs when a Character signs in, before Neocom Desk gives it a session.** The server compares the Character's EVE owner hash with the one stored on its billed-by pointer (`corpTaxBookBilledBy/char:<id>`, field `ownerHash`). If they differ, it removes `char:<id>` from every Corp Tax Book line and reader list in the books that bill the Character. A sign-in is the only path every new owner must take, so the new owner cannot skip the check the way they could skip the delayed Player claim. A failed check is logged and never blocks the sign-in. Rules are unchanged: a line keeps `uid`, and readers keep `uids`. That rules out option B, the `readerKeys` rules rewrite.
- **A Miner remembers the Character in `ownerChangedIds`, and its readers leave that Character out**, like an officer claim. So a later rebuild of the readers (the daily payment readers refresh, a notice or a snapshot) does not hand `char:<id>` back. The Character stays in the Miner's `characterIds`, so its old mining still counts. An officer unlinks it to move the new owner's mining to a Miner of their own.
- **Limits.**
  - A pointer with no stored hash yet is judged by the Character's Player link, if the old owner ever proved it. Without one, the pointer is stamped with the first hash seen and never judged. A Character sold before that first sign-in keeps its reads.
  - A Character with no Miner doc (a solo Miner) has nowhere to hold the exclusion. Its payment readers come back at the next refresh, so the new owner sees that Character's own payments. No other Character's records are exposed.
  - Lines the old owner's ledger re-reads keep their dropped `uid` unless the row's figures change.
  - A Character that returns to its old owner is dropped again at that owner's sign-in.
  - Some writers set `uids` from a Miner's `characterIds` without `ownerChangedIds`: closing a guest's account, promoting a proven officer claim, and a one-Character dismissal. They can hand `char:<id>` back. Each needs an officer action on that Miner.
