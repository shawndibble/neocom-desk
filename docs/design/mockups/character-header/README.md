# Character header (Issue #7210)

Story: `mockups-characterheader--*` (`src/mockups/CharacterHeader.stories.tsx`). First draft mockup; sample data. The ticket's Agent Brief text wins over the picture where they differ.

One header for Overview, Clones, Employment History and SRP. The portrait and name open Show Info; corporation and alliance are plain lines; the achievement line is gone; the identity block is as tall as the 64 px portrait.

| View | Screenshot |
|---|---|
| Overview, variant A (recommended): Next and scope share one row under the tabs, 1440 | ![](overview-a-1440.png) |
| Overview, variant A, 390 | ![](overview-a-390.png) |
| Overview, variant B: scope at the end of the tab row, 390 | ![](overview-b-390.png) |
| Clones, 390 | ![](clones-390.png) |
| Employment History, 390 | ![](employment-390.png) |

## Notes

- Phone cluster is always ⋮ then bell on every tab. Refresh and Export live in the ⋮ on a phone; desktop keeps Refresh beside it. Three icons beside the name clip it.
- B squeezes the tab row (Employment History is cut off) and loses room for the data age, so A is recommended.
- The name drops to `text-lg` on a phone; a long name still truncates with an ellipsis.
- Today's headers are the real pages; compare against `/overview`, `/clones`, `/employment-history` at 390.

## New components in this mockup

`SharedCharacterHeader` (portrait and name open Show Info, plain corporation and alliance lines, cluster at the end of the identity row) and `OverviewSecondRow` (Next bar and scope control on one row under the tabs).
