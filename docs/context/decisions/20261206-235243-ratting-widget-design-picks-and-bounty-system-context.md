# Scope decisions — Ratting widget design picks and bounty system context (issue #7195)

_Recorded 2026-12-06 · issue #7195._

- **A bounty tick's system is `context_id` when `context_id_type` is `system_id`.** The ESI spec lists `system_id` among the context types but does not say which ref types use it; the bounty ticks of a real journal carry it. A tick without it still counts in sessions, ISK and hours, but has no system row. `ess_escrow_transfer` counts in the total ISK only (no system, no time), so ISK per hour is session ISK over session hours.
- **A session that crosses systems spreads its hours across them by tick.** Sessions per system count the sessions that touched it; the session's own system is the one with most ISK. A system under one hour in total is listed but never called best.
- **Sessions are built per Character, then added.** Two Characters ratting at once do not merge into one session; hours add, so ISK per hour across All is per Character-hour.
- **Faction and system names come from the feed, not the builder.** The builders are synchronous, so the `ratting` feed resolves NPC factions (`loadNpcFactions`) and system names once and the builder reads them. The feed reads the journal with the device archive (`loadWalletJournalHistory`), unlike the Wallet widget's 30-day read.
- **Fighter role gains Ratting.** It sits after Kills; Ratting is the money side of fighting.
- **Corp tax of 0 shows the unknown dash, not 0.** The column stays so the picker offers it.
