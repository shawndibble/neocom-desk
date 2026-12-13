# Scope decisions — SRP views are the Killmail dialog with a claim summary, doctrine marks and claim actions

_Recorded 2026-12-13._

- **SRP has no killmail view of its own.** Member and officer views are `KillmailDialog` with three optional parts a caller fills: `summary` (replaces the Jita cost block, so only one set of ISK figures shows), `itemMarks` and `actions`. The dialog knows nothing about SRP; another feature uses the same three parts.
- **Every killmail link on an SRP page opens the SRP version**, so one link never gives two different dialogs. A claim with no killmail hash keeps the zKillboard link.
- **Officers can Reject and Approve from the dialog**, with the same blocked reasons as the queue. The dialog closes first, so the reject reason dialog is not stacked on it. The claim side panel keeps its own buttons.
- **A filed claim's dialog shows its state and amount, not a fresh payout quote**, which could differ from what was claimed, and no doctrine marks because a member's claim record carries no doctrine check.
