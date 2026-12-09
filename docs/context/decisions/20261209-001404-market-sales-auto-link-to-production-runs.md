# Scope decisions — Market sales auto-link to Production Runs

_Recorded 2026-12-09._

- **A wallet sale links itself to a Production Run, applied immediately and marked Auto.** The sale counts toward sold quantity and profit at once; the pilot does not confirm each one. The run's edit modal tags it "Auto". Matching never creates a sale the wallet does not show.
- **First in, first out, oldest run first.** Sales are worked through oldest first; each fills the oldest run of that product with units left that was logged on or before the sale, then the next. A sale before a run was logged never matches it. Same ordering as the transaction-history margin.
- **Units a run has already taken are not offered again.** A run's room is its quantity minus sale links, watched-order fills and Run Losses. A wallet transaction linked in full is never matched again; a part-linked one fills only what is left of it.
- **Matches are stored, not recomputed.** Each is a real sale link with `auto: true` (id `<characterId>:auto:<transactionId>:<runId>`), so profit does not shift when later runs are logged or old wallet history rolls off. Additive optional field; dev and prod share one Firestore.
- **Removing an auto link unlinks that sale for good.** The transaction is recorded in the run's `dismissedSaleTransactionIds` and is never auto-linked to any run again. The pilot then links it where it belongs: another run's Sold menu, or leaves it. There is no "used myself" marker: units a pilot consumed are written off with Run Loss, which already lowers a run's room.
- **It runs while the Industry page is open**, on mount and whenever runs, links, watches or losses change, over the wallet history Neocom Desk already keeps. Invention runs and corporation wallets are left out.
