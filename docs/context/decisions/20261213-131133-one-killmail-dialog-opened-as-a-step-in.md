# Scope decisions — One killmail dialog, opened as a step in the info-dialog history

_Recorded 2026-12-13._

- **Every list of killmails opens the same Killmail dialog.** Rows no longer expand in place or
  leave for zKillboard; the dialog carries the zKillboard link. The SRP review views stay as they
  are, because they compare the fit with the doctrine.
- **The dialog is a `?info=killmail-<id>[-<hash>]` step**, so Back walks killmail and Show Info
  dialogs one at a time. A link without a hash asks zKillboard for it. The popular-fit dialog stays
  local state, under the chain, because it steps through several losses. The first `?info=` step
  opened from any dialog still has a Back arrow, and closing it returns to that dialog.
- **A pod is listed under the ship it left.** A capsule loss joins the same pilot's latest ship loss
  in the same list within the 15 minutes before it. The old 5-minute window split real pairs (one
  was about 6 minutes apart). No system check, because a pod can jump out and die next door and
  still belongs to its ship. Two ship losses never merge.
