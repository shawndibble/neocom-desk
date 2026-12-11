# Scope decisions — Public Info shows a corporation's or alliance's open wars (issue #7304)

_Recorded 2026-12-11 · issue #7304._

- **Public Info's Corporation and Alliance tabs show an "At war" row for any corporation or alliance, read from the published open-wars list.** A pilot checking a corporation before joining it, or before flying its courier contract, sees the wars beside its other facts. This is open wars, not war eligibility: `20261112-055723` ruled out a per-corporation eligibility view and still does.
- **The row counts wars on every side.** Aggressor, defender and ally all count, through `openWarsOf`, not `warsAgainst`, which drops the wars an entity declared because it answers "who can shoot me". A corporation's row includes its alliance's wars.
- **The row never says "no open wars".** The list reaches back about 15 months of war ids (measured 2026-12-10), so a very old war can be missing. With no match, a stale list or a failed read the row is absent. The owner accepted the 15-month reach as it is.
- **Three opposing parties are named; the rest open in place.** "+N more" is a text action that lists them all in place and "Show fewer" closes them, not a link out: zKillboard has a page per war, not one per corporation's wars. Rules out war history, war-target marks on the Local list, and any change to the published list or its 6-hour refresh.
