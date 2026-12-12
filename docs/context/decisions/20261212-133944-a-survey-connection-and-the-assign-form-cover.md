# Scope decisions — A Survey connection and the Assign form cover every Character

_Recorded 2026-12-12._

- **Assign Taxes covers every Character's ore.** A pilot puts their alts on the same moon at once, so a Survey connection applies to every Character's Mining Ledger, not only the one that clicked. Supersedes "Per Character" in `20261021-184224` and "Rules out per-Character connections" in `20261026-130446`. Still one connection at a time; its stored `characterId` now means who connected. An alt is billed to its own record of that Payee when it has one, else to the connecting Character's (Payees already read as one, `20261117-012945`). Accepted: an alt on another moon in the same system, mining the same ore types in the window, is claimed too. Stop or edit that day.
- **The Assign form takes the other Characters with it.** When other Characters have unassigned ore on the same day and system, the form lists them, ticked. They get the same Payee, tax % and label, each valued on its own ore. Ore types unticked in the form are left out for them too; typed ISK values stay with the open row.
- **The Auto Assignment bar no longer names a Character,** since the connection covers them all. Supersedes "(Character, with several tracked)" in `20261026-130446`.
