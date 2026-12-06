# Scope decisions — Science jobs reuse the engineering complex presets; only the lab rigs are their own

_Recorded 2026-12-05. Narrows "Science jobs get their own facility presets" in `20261205-155955-an-invention-plan-is-its-own-single-page.md`._

- **An Invention Plan's facility is the same `FacilityKind` as a Build Plan's: NPC station, Raitaru, Azbel or Sotiyo.** The science cost and time bonuses of those structures (SDE attrs 2601 and 2602: 0.97/0.85, 0.96/0.80, 0.95/0.70) equal the manufacturing ones the presets already carry. Separate science presets would hold the same numbers and need a second facility picker. The material bonus is never applied to copying or invention.
- **Lab rigs are their own rig kinds in the same `rigFit` slots.** M-Set, L-Set and XL-Set lab rigs (time −20/−24 %, cost −10/−12 %, ×1.0/1.9/2.1 by security) are listed only in the Invention Plan's rig selects. Manufacturing bonuses ignore them, and the invention fee and duration ignore ME/TE rigs.
- **Copy fees and science durations are shown as estimates.** The copy fee is charged on runs × copies and Advanced Industry is applied to copying and invention, both still unverified in game (`docs/research/invention-mechanics.md`).
