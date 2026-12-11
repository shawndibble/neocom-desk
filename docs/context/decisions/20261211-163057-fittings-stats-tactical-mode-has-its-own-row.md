# Scope decisions — Fittings stats: Tactical mode has its own row above Damage & Tank

_Recorded 2026-12-11._

- **The Tactical mode picker sits in its own row in the stats column, between the notes and Damage & Tank, not in the Situation panel.** Supersedes the Situation list in `20261016-175048` ("Situation: Tactical mode, Abyssal, …") and the placement in `20260926-155124`. A mode changes the hull's stats and, on a Tactical Destroyer, is the first thing a pilot sets, so it should not need a panel opened. Situation keeps Abyssal weather, Projected effects and Overheat all.
- **The Situation trigger no longer names a non-default mode.** The picker is always on screen with the mode in it, so echoing it on a closed trigger would say it twice. The trigger still carries the weather, the projected ship count, the bursts seen and the overheat flag.
- **The row shows only on a hull with modes, and while stats load or fail.** Changing mode is not gated on the figures being ready.
