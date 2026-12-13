# Scope decisions — One killmail dialog, opened as a step in the info-dialog history

_Recorded 2026-12-13._

- **Every list of killmails opens the same Killmail dialog.** Rows no longer expand in place or
  leave for zKillboard; the dialog carries the zKillboard link. The SRP review views stay as they
  are, because they compare the fit with the doctrine.
- **The dialog is a `?info=killmail-<id>[-<hash>]` step**, so Back walks killmail and Show Info
  dialogs one at a time. A link without a hash asks zKillboard for it. The popular-fit dialog stays
  local state, under the chain, because it steps through several losses.
- **A pod is listed under the ship it left.** A capsule loss joins the same pilot's latest ship loss
  at that location within 15 minutes before it (5 missed real pairs). Two ship losses never merge.
