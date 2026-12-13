# Scope decisions — Mining opens Tax unless there are logs and no tax records; Logs is hidden without logs

_Recorded 2026-12-13._

- **Mining shows only the tabs that have something on them.** Logs needs a ledger entry. Tax needs a ledger entry or a tax record; with no logs, a saved payee, a corp book, unsynced assignments or a ledger we could not read also keep it, so money owed and reauth prompts are never hidden. With neither, Survey is the only tab.
- **Mining lands on Tax when there is a tax record, else on Logs, else on Survey.** Unsynced means no character's assignments have ever been pulled here. The page's tab bar is the only thing hidden; the navigation rail and palette still list every Mining tab. A link that names Tax is followed even when the tab would be hidden, because Survey's moon-tax action goes there before EVE's daily ledger shows the mining.
- **This replaces "Mining opens on the Overview tab" (20260924-202220).** That tab is now called Logs, lives at `/mining/logs`, and is no longer the default.
