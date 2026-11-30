# Vetting: read zKillboard kill history and flag kills on our members

Mockup only, no product code. No issue yet. Stories: `src/mockups/VettingKills.stories.tsx` (title `mockups/VettingKills`; parts in `vettingKillsParts.tsx`, sample data in `vettingKillsFixtures.ts`). Shots at 1440 and 390 (`-1440.png`, `-phone-390.png`). Sample data; the scope decision (`docs/context/decisions/20261130-100254-vetting-reads-zkillboard-kill-history-and-flags-kills.md`) wins over the picture where they differ.

In the mockup the kill findings sit in their own "Kill history" panel under Data we read, because the real flag list only renders the nine existing checks. In the build the three new flags join the one Flags list, and the Kill history panel keeps the totals, most flown and most active in.

## Today vs proposed

| | Today | Proposed |
|---|---|---|
| Report | ![](report-today-1440.png) | ![](report-1440.png) |
| Report, phone | ![](report-today-phone-390.png) | ![](report-phone-390.png) |

## States

| State | 1440 | 390 |
|---|---|---|
| Nothing posted to zKillboard (a result, not a clearance) | ![](report-clean-1440.png) | ![](report-clean-phone-390.png) |
| zKillboard did not answer (the check could not run) | ![](report-unreachable-1440.png) | ![](report-unreachable-phone-390.png) |
| Data we read, Kill history tab | ![](kill-history-1440.png) | ![](kill-history-phone-390.png) |
| Kill history, Flagged only | ![](kill-history-flagged-1440.png) | ![](kill-history-flagged-phone-390.png) |
| Consent terms with the new row | ![](consent-1440.png) | ![](consent-phone-390.png) |

## Design choices

1. **A seventh source, not a new page.** Kill history is a tab on `Data we read` beside the six sources, with the same character switcher, flagged-row tint and Flag link. A second show control narrows to All, Kills, Losses or Flagged.
2. **Three flags.** Killed our members (Serious): the victim is in our corporation or alliance. Lost a ship to our members (Ask about). Flew with the watchlist (Ask about): on the same side as a watchlist pilot. Killing a watchlist pilot is not flagged.
3. **Each flag lists its killmails** in the same disclosure the other flags use, with a link to the same rows in the tab.
4. **Totals are context, not a score.** Kills, losses, ISK, flies alone, most flown, most active in. No ratio, no grade.
5. **Empty and failed are different.** Empty says it is not clearance. A failed read is "could not run", never "nothing found".
6. **Consent says it is public and needs no sign-in**, so it is read for every declared character.

## New components

- `KillHistoryPanel`: the report's section.
- `KillHistoryTab`: the seventh tab's content on the existing Data we read page.
- `ConsentTermsKills`: one more row in the consent terms.
- `NewFlagLink`: the Flag column's link.
