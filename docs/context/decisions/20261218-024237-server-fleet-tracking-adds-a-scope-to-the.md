# Scope decisions — Server fleet tracking adds a scope to the Alerts Grant

_Recorded 2026-12-18._

- **Fleet read is an optional scope on the existing Alerts Grant, with a 12 hour cap.** Shawn, 2026-12-17: add only the missing permission when a Character has none, and add to the existing ones when it does. This rules out a separate fleet grant and a second token per Character. Supersedes the 24 hour cap in ADR 0036's proposal.
