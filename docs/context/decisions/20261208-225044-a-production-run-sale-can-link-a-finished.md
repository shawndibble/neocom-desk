# Scope decisions — A Production Run sale can link a finished contract

_Recorded 2026-12-08._

- **A contract links as a sale only when it held one item type and nothing was asked back.** Every line is included and the same type as the run's product, in any number of lines; the quantity is their sum. Mixed contracts would need a guessed split of the price, so they are left out.
- **Only contracts the Character issued, finished, as item exchange or auction.** A contract the Character bought, a corporation contract, a courier or a loan never lists. This is for sales, not purchases.
- **An auction sells at its highest bid.** The contract's own `price` is the starting bid, so a finished auction reads `getCharacterContractBids` and uses the largest amount; one with no bid on record is left out.
- **The unit price is the contract price over the quantity, linked once.** The link id is `<characterId>:contract:<contractId>` and a linked contract never lists again. `contractId` is an optional additive field on the sale link, so dev and prod sharing one Firestore stay compatible.
- **The picker reads at most the 60 newest finished issued contracts.** Their items are cached for a long time, so reopening is cheap; older sales are linked through Manual / Private Sale.
