# Scope decisions — Delete all data and the 90-day clean-up remove Self-proven links

_Recorded 2026-12-11._

- **Delete all data unlinks each Character on the device from its Player** (`playerCharacters/{id}` deleted,
  the id removed from `players/{playerId}`, the Player deleted when empty). Owner-approved; it supersedes the
  "no time limit" line of PR #7339. The server unlinks only the signed-in Character, the same check as
  `deleteAlertGrant`, and only a link proven under the caller's owner hash, so a sold Character's old owner
  cannot drop the new owner's link. The 90-day clean-up has no caller and unlinks whatever link is there.
- **A Player whose id is the unlinked Character's id is re-keyed** to its lowest remaining member whose id
  no other Player holds, and the remaining links follow, so the deleted Character's ID does not live on as
  another Player's id. A Player named by another member keeps its id. If every remaining member's id is already another Player's
  (not seen in practice), the Player keeps the old id rather than overwrite one.
- **The client unlink is best-effort** (5 s cap, errors swallowed, not counted as an unpurged Character).
  Functions deploy by hand, so the client ships before the action exists; the 90-day clean-up is the fallback.
- **The 90-day clean-up unlinks the idle Character too**, since it already deletes everything else it holds.
- **Corp Tax Book groupings stay.** A Miner keeps its stored `characterIds`, `provenCharacterIds` and widened
  `uids`; those are the corporation's records. Only later officer groupings see the Character as unproven
  (`provenAmong`, `promoteProvenClaims`), so it needs the miner's confirmation like any officer claim. If the
  Character logs in again, the claim re-creates the link.
