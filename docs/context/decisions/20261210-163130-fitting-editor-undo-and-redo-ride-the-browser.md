# Scope decisions — Fitting editor Undo and Redo ride the browser history (issue #7288)

_Recorded 2026-12-10 · issue #7288._

- **Undo and Redo in the Fitting editor are the browser's Back and Forward, bounded to one editing session.** Each fit edit already pushes its Share Code as a history entry, so the controls navigate that history rather than keep a second stack; this is what keeps them in step with the browser's own buttons. The same step by Back or Forward gives the same result.
- **Session depth lives in the history entry's state** (`fittingHistory.ts`): a session id and a depth. Opening a Fitting (paste, library, My Fittings, a link, a reload onto an unmarked entry) starts a session at depth 0; a fit edit pushes depth + 1; a coalesced edit keeps its depth. Undo is offered only above depth 0, so it never leaves the editor or steps into the Fitting opened before.
- **Redo is offered only when the editor saw the forward entries made**: it remembers the deepest entry pushed in this session while the page stays mounted. After a reload, or after leaving the editor and coming back, Redo is off even where the browser's Forward still works. The browser does not say whether a forward entry exists, so the control errs towards off rather than navigate somewhere else.
- **One Undo always changes the fit.** An entry that shows the same fit as the one left (the implants dialog pushes one) is stepped over.
- **A step inside a session keeps the Fitting's name and its My Fittings record.** Neither is in the Share Code; before this, Back reset the name to the hull's and dropped the record, so the next Save made a new one. Back past the session's first entry still resets both, as before.
- **An oversized Fitting (too large for a Share Code) has no Undo.** It is kept as a draft with no history entries to step through.
- **Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y (⌘Z, ⇧⌘Z on Apple; no ⌘Y) are left to the browser inside a text field, while disabled and under an open dialog.** They only claim the key when they act.
- **On desktop the two are icon buttons at the start of the header actions; below desktop they are the first two items of the header's ⋮ menu**, where the phone header already keeps Rename and Export. Two more icon buttons would wrap the compact header row.
