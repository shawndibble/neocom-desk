# Scope decisions — No client reads the Player layer (issue #7355)

_Recorded 2026-12-12 · issue #7355._

- **No client reads `players` or `playerCharacters`; only the Admin SDK does.** The rules let a Character read its Player by uid, but a sold Character keeps its uid `char:{id}` (only its ownerHash changes), so the buyer could read the seller's other Characters until the stale link dropped. No screen reads either collection from the browser, so both are now closed to every client. This narrows `20261119-215741-player-one-persons-characters-in-two-layers.md`'s "readable only by the Player's own characters" to "read server-side only" and keeps its rule that a sold character does not stay with its old owner. Rules out an ownerHash check in the rule, which would keep a client read nobody uses.
