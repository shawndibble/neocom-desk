# Scope decisions — Planetary Industry opens on Colonies for pilots with colonies (issue #7209)

_Recorded 2026-12-07 · issue #7209._

- **Applies at every width.** A pilot with colonies checks extractor timers and storage, on a phone or beside the client; a width split would make the same URL open different tabs. Only the bare `/planetary-industry` path is affected; an explicit tab path is never overridden.
- **Colonies counts the active Character's colonies, plus alts' when "Show alts' colonies" is on.** Plan stays the start for a pilot who has not set up PI.
- **The page shows a spinner until the colonies snapshot resolves, then picks once.** No Plan flash, and a later refresh never moves the pilot. Inbound links to the bare path (Overview PI widget, alerts, the shortcut) land on Colonies too, which is where their extractor timers live.
- **Remembering the last tab is out of scope.**
