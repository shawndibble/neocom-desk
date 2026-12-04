# Scope decisions — Show Info opened from Show Info adds a history step

_Recorded 2026-12-03._

- **Opening Show Info from an open Show Info pushes a history entry that counts its depth (`infoDepth` in the entry's state), not a replace.** Shawn had no way back to the first dialog after following a name inside it. Browser Back, the phone back button and a Back arrow before the dialog title (shown from depth 2) now each step back one dialog. This overrides PR #2660's "drill-down replaces, so one Close or Back returns to the page" for Back only.
- **Close still leaves every step at once.** It goes back to the first Show Info entry and replaces it with the page URL without `info`, built from the URL at close time so a param the page changed meanwhile is kept. Back after Close never reopens a dialog. Rules out Close stepping back one dialog at a time.
- **The way back is a lone back caret `IconButton` before the dialog title, not a "‹ label" crumb.** The header already holds the title, Open in EVE and Close, and is tight on a phone. It is a second Back on purpose, unlike DESIGN.md's Origin crumb ("not a second Back"), which is about pages.
- **A depth counts only within the page load that wrote it (`infoPageLoad`, a random id per load).** After a reload, history entries from before it belong to an earlier document: going back to one reloads the app instead of firing popstate, so a multi-step Close could not finish. A reloaded Show Info acts like a cold one: no Back arrow, and Close replaces.
