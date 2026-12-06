# Scope decisions — Appraisal says Reprocess, matching the EVE client menu

_Recorded 2026-12-06._

- **The Appraisal page names the action "Reprocess", not "Refine".** The EVE client's right-click menu says Reprocess and its window is Reprocessing, so a pilot looking for the action finds the word the page used. This covers every player-facing string on the Appraisal page and its share screen: the Reprocess total column and chip, the Reprocess copy list, the Sell plan's Reprocess step, and the Reprocess breakdown. Never a "Refine/Reprocess" slash label.
- **The Reprocess breakdown keeps its name wherever it opens.** The Mining Tax overview's button that opens the same modal, and the Settings yield hint that points to it, say "Reprocess breakdown" too.
- **The rest of the app keeps "refine" for now.** Mining Tax ("Refined value", "Refine +/−"), Assets' ore decision and Industry's Buy ore still say refine; moving them is a separate change. The **Refining Setup** term, "Refinery" (a moon structure) and PI's "Refined" tier are different things and never change with this. Code identifiers keep `refine`.
