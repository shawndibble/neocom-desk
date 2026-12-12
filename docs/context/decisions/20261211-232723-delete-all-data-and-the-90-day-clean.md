# Scope decisions — Delete all data and the 90-day clean-up remove Self-proven links

_Recorded 2026-12-11._

- **Delete all data unlinks each Character on the device from its Player** (`playerCharacters/{id}` deleted,
  the id removed from `players/{playerId}`, the Player deleted when empty). Owner-approved; it supersedes the
  "no time limit" line of PR #7339. The server unlinks only the signed-in Character, the same check as
  `deleteAlertGrant`, and does not compare owner hashes: a new owner removing a sold Character's old link only
  does what the next claim would.
- **A Player named by the unlinked Character is re-keyed** to its lowest remaining member, and the remaining
  links follow, so the deleted Character's ID does not live on as another Player's id. If that id is already
  taken the Player keeps its old id.
- **The client unlink is best-effort** (5 s cap, errors swallowed, not counted as an unpurged Character).
  Functions deploy by hand, so the client ships before the action exists; the 90-day clean-up is the fallback.
- **The 90-day clean-up unlinks the idle Character too**, since it already deletes everything else it holds.
- **Corp Tax Book groupings stay.** A Miner keeps its stored `characterIds`, `provenCharacterIds` and widened
  `uids`; those are the corporation's records. Only later officer groupings see the Character as unproven
  (`provenAmong`, `promoteProvenClaims`), so it needs the miner's confirmation like any officer claim. If the
  Character logs in again, the claim re-creates the link.
