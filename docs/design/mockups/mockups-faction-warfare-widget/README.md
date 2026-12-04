# Faction Warfare widget (#7028)

Stories: `mockups-factionwarfarewidget--*` in `src/mockups/FactionWarfareWidget.stories.tsx`. Each story draws S, M, L and F; the `_phone` ones are the 390 view. Screenshots (`npm run ui:shot -- mockups-factionwarfarewidget--<story>`) are not committed yet.

Option A of each question is the built widget (the real builder, not a hand-made model).

| Question | A (picked) | B | C |
|---|---|---|---|
| 1. Key number | `q1-numbera-victorypointslastweek`: victory points last week, summed; kills beside it | `q1-numberb-killslastweek` | `q1-numberc-currentrank`: cannot be summed |
| 2. Chart | `q2-charta-barsladder`: S yesterday vs last week, M bar per Character, L/F grouped bars | `q2-chartb-rankringladder`: S rank ring | none |
| 3. Table | `q3-tablea-tencolumnsbypriority`: ten columns, fitted by priority, row opens every figure | `q3-tableb-fourmergedcolumns`: four columns, "310 wk · 40 yd" cells | none |
| States | `empty-nocharacterenlisted`, `permissionmissing` | | |

## Picks and why

- Q1 A. Victory points are what the militia rewards and the figure that moves. Rank cannot be summed and has no known top value, so a rank headline or ring would need a number the game does not give.
- Q2 A. Only the three buckets the game reports, no stored daily series (empty at first, gaps, and the Feb 2027 rework may change the figures' meaning). F adds a table of what the chart omits instead of a trend line.
- Q3 A. Option B hides totals and the enlisted date and merges two figures into one cell, so it cannot be sorted or exported by column. Ten columns fit by priority at every size; the picker offers all of them.

Decision record: `docs/context/decisions/20261204-011341-faction-warfare-widget-design-picks-default-on-permission.md`.
