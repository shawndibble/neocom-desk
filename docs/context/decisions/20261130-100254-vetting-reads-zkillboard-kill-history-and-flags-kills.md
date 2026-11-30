# Scope decisions — Vetting reads zKillboard kill history and flags kills on our members

_Recorded 2026-11-30._

- **zKillboard is a seventh source, and the one that needs no scope.** Kill history is public,
  so it is read for every Character a pilot adds, including one that declined every ESI scope.
  It reverses the first build's "Not in the first build: zKillboard checks" (20261112-063331).
  It is read with the rest when a Character is added, and the report keeps the rows.
- **What is read.** One kills list and one losses list per character from
  `zkillboard.com/api/{kills|losses}/characterID/{id}/`. The list carries each killmail's
  victim and attackers with corporation and alliance ids, so no per-killmail ESI call is made.
  The newest 200 of each per character, from the last 12 months; the report's totals count
  what zKillboard returned for that window and say when the cap cut the list.
- **Three new checks.** "Killed our members" (Serious): a character was on a killmail whose
  victim is in the reviewing corporation or its alliance. "Lost a ship to our members" (Ask
  about): a character was the victim of a killmail with one of our corporation's or alliance's
  pilots among the attackers. "Flew with the watchlist" (Ask about): a character was on a kill
  with a fellow attacker from a watchlist corporation, alliance or character; killing a
  watchlist pilot, and losses, are not checked.
  "Ours" is the reviewing corporation's id and its alliance id when the pilot presses Send.
  Fellow attackers are matched by corporation and alliance, and by character for the first 20
  on a killmail, so a very large fleet can hide a single watchlist character but not a corporation.
  None of these says the pilot did anything wrong; a flag is a reason to ask.
- **A review stored before this never says "clear" for it.** A Character read without a kills
  list counts as not read, and the review shows no Kill history tab or row count, so an older
  report cannot claim a history was checked. Stored data stays additive and backward compatible.
- **Nothing found is not clearance, and a failed read is not "nothing found".** zKillboard
  shows only what has been posted. An empty history says so in words. When zKillboard did not
  answer, the check is listed under "could not run", never as passed, like a source the pilot
  did not share.
- **It joins Data we read, not a page of its own.** A "Kill history" tab beside the six
  sources, with the same character switcher, flagged-row tint and flag links (ADR 0035). The
  report gets a "Kill history" section: the findings, kills and losses with ISK, most flown,
  most active in. The consent terms get one more row, stating that it is public and needs no
  sign-in.
- **The report also shows** kills and losses with ISK, the share of kills flown alone, the last
  kill or loss, the four most flown ships and three most active systems. A killmail two of the
  pilot's Characters were on counts once. A failed read leaves no Kill history tab or count.
- **No new retention.** Kill rows are kept and deleted with the review, exactly like the other
  sources (30 days after the decision, 90 if nobody decides).
- **Not in this build:** corporation-wide kill history for an applicant's past corporations,
  kills while in a given corporation, and any score or ranking from a pilot's kill-to-loss ratio.
