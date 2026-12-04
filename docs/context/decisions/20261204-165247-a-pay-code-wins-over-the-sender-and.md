# Scope decisions — A pay code wins over the sender, and a payment is read by the Miner it pays

_Recorded 2026-12-04._

A player paid their moon tax from an alt in another corporation, with their pay code in the reason. The book could put it on the wrong Miner, and the player's Tax tab could not read it at all, so it reported the donation as "not credited" and asked them to pay again.

- **A pay code that names one Miner credits that Miner, whoever sent it.** This includes a Character that is grouped or has mined in the book, which used to be credited to its own Miner whatever code it carried. A code that names more than one Miner, or none, falls back to the sender, then to an earlier payer, as before. A payment already placed does not move: an officer reassigns it.
- **A payment is readable by the Characters of the Miner it pays.** Each payment now carries `uids`: the Miner's reader Characters, as for Late notices and accounts. Its `uid` is still the sender's, so the sender keeps reading what they sent. This supersedes, for payments only, "No copied reader lists" in `20261120-235011`. Mined rows still carry no `uids`.
  - **No queue and no epoch.** `uids` is written by every act that sets a payment's Miner: a sync, recording, assigning, reassigning, claiming, a member's declaration, a regroup and a promoted claim. The daily full scheduled run then repairs any payment whose `uids` drifted from its Miner, for example after an unlink, and gives older payments theirs. A change in readers can therefore take up to a day to reach a payment.
  - **Miners now see the sender and reason of a donation paid with their code,** even when a stranger sent it. That is what they paid with, so it is not a disclosure.
- **The Tax tab also reads the payments the player's other Characters sent to a book,** including Characters outside that corporation. These count as sent, so they no longer show as "not credited". They are never offered to claim: a claim credits the claiming Character's own Miner, which for an alt outside the corporation is not the player's. Such a donation without a code stays Unmatched for an officer.
