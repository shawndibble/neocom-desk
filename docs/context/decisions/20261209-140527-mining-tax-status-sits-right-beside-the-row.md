# Scope decisions — Mining Tax Status sits right, beside the row menu

_Recorded 2026-12-09._

- **The Mining Tax Status pill right-aligns off the phone, flush to the row ⋮ menu, and skips the sort-icon gutter other right-aligned columns keep.** #4883 centred it, and a short Paid pill centred in a column floored at the header still left a wide gap before the menu. Right-aligned without the gutter, the pill reads as the row's last word next to its actions. This rules out going back to centring. The gutter lines numbers up under a header label, and a pill has nothing to line up.
- **The Character column is sized to the longest name on screen, in tiers like Status, and never wraps.** A fixed 7rem wrapped ordinary two-word names while Payee had spare room. Past the widest tier a name truncates with a hover hint.
- **Off the phone, a Payee's refinery or label wraps to its own line under the name instead of truncating them together.** The phone card keeps the single inline run.
- **The Ore and Est. value columns appear by the Tax tab's own width (72rem and 60rem), not the viewport's.** Payee is the only column without a set width, so with the sidebar open at about 1100px the viewport queries kept every column and squeezed Payee to a letter. Est. value goes first because Tax owed is the figure a pilot acts on.
