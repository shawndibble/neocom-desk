# Scope decisions — Loop may skip a picked hub; Sell column after fees

_Recorded 2026-12-06._

- **The Loop may leave out a picked hub.** `planLoop` ranks every order of every subset of the picked hubs (the start hub always stays; a start that is not a hub keeps at least two), by ISK per jump as before. A hub that adds jumps but too little profit, such as one reached after the order slots or Max spend ran out, is dropped, and the panel says "Skipped X: the loop earns more per jump without it." It names no cause beyond that, since the ranking proves only that. Five hubs is at most 325 orders, small enough to try them all.
- **An empty leg says why.** To the first hub, back to the start, Max spend used up, no free order slot, or nothing worth carrying, read from the leg plan's binding limit. Dropping dead hubs does not remove empty legs: a stop that only sells still has an empty leg out of it.
- **The legs table's Sell column is after fees.** For each leg, the sum of cost plus profit of every line sold at its destination. That is the ISK the sales bring, so the Sell column minus the Spend column adds up to the loop's profit. The list price before fees stays in the Sell section and in Copy multisell.
- **One way gets Copy multisell** beside Copy multibuy in the trip panel (not in the compact trip bar, which has no room), with the same `Name Price` lines as Loop.
