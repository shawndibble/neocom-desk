# Scope decisions — Star Map system note shows in the name label, not a tooltip (issue #6926)

_Recorded 2026-12-03 · issue #6926._

- **A system note's first line follows the system's name label on the Star Map while the system is hovered or selected.** The map has no DOM tooltip per system: hover only forces the name label onto the canvas, so that label is the "existing system tooltip" the ticket names. Selection counts as focus, which also gives touch (no hover) a way to read it. The line is cut to 40 characters; the full note is in the panel. When the longer label fits nowhere, the hovered or selected system falls back to its bare name rather than losing its label. A separate DOM tooltip over the canvas is ruled out.
