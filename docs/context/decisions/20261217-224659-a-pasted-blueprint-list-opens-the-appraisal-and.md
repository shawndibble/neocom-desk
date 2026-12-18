# Scope decisions — A pasted blueprint list opens the Appraisal, and the plan importer takes any item list

_Recorded 2026-12-17._

- **A pasted blueprint list opens the Appraisal, not a Build Group (supersedes `20261008-050524`).** Blueprints are mostly sold by contract, so the Appraisal resolves a line that is not on the market but has public contract offers into a row with no market price, and every row gets a Contract column: the lowest buy-now price each (auctions count only at their buyout; wanted-item, PLEX-asking and multi-line bundle contracts are ignored), linking to the Contracts item search for that type. Plans are made from the importer instead.
- **The plan importer takes any list.** The Industry "Import a fit" dialog is now "Import a list of items": an EFT fit as before, or any item, inventory or blueprint list (no ship header; a blueprint line is one run, an item line is its quantity). Pasting the same list twice makes a second group.
- **The Appraisal's owned-stock controls are hidden by default.** "Minus what I own at" and "Include items on ships" show only when the page that opened the Appraisal needs them (a fitting) or while the saved choice is ticked, and stay for the visit once shown so they can be unticked.
- **The Contract figure is the lowest of whatever is for sale.** It does not separate an original from a copy, and a stacked contract shows its price each, not its total (owner: "the lowest whatever shows up that is not a bid"). Revisit if a copy's price keeps standing in for an original's.
