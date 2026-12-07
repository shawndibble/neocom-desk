# Scope decisions — When it's active: local hours for non-whole-hour time zones (issue #7194)

_Recorded 2026-12-06 · issue #7194._

- **Whole-hour bins, shifted by the whole-hour part of the offset.** zKillboard bins are whole UTC hours. In a half-hour zone (India, Newfoundland, Nepal) the chart shifts by the whole hours and labels each bin with its real local start, e.g. 5:30. Play hours are picked in whole hours and mark the bins that start in that range. It rules out re-binning counts across half hours, which the data can't support.
- **DST uses the offset at now for the whole chart.** One offset for all 24 bins. Kills from the other half of the year sit one hour off. Accepted: the data is all-time and the chart is a rough pattern.
- **Play hours are stored as whole local hours.** Ticket choice. On a device in another time zone the synced range reads at the same clock hours, and under EVE time in a half-hour zone the marked window sits 30 minutes late. Accepted: storing a zone beside the hours is a follow-up if pilots travel.
