# Hauling › Loop (issue #7136)

Source: `src/mockups/HaulingLoop.stories.tsx` (`mockups-haulingloop--*`). Sample data; the ticket text wins over the picture.

New components: Trip shape switch + hub chips (`SegmentedControl` and `FilterChip`), Loop headline, Loop leg list (`DataTable`), Lane scan progress (`ProgressBar`). The rail is the existing `HaulingTripRail`; its body stands in for today's Trip Plan list. Fewer than two hubs picked: "Pick at least two hubs to plan a loop."

Not chosen yet: **A** opens a leg's items in the rail; **B** opens them in place under the leg row.

| State | Screenshot |
|---|---|
| Today: One way (story `pages-market-hauling--hauling`) | ![](today-1440.png) |
| A: Loop, four hubs, leg 2 open in the rail | ![](loop-1440.png) |
| A, phone (390): no rail; a leg row opens the Trip Plan in a slide-over (not drawn) | ![](loop-390.png) |
| B: leg rows open in place, leg 2 open | ![](rows-open-in-place-1440.png) |
| B, phone (390) | ![](rows-open-in-place-390.png) |
| First load: one progress line across every one-way lane | ![](loading-1440.png) |
| No Current System: starts and ends at the first chosen hub | ![](no-location-1440.png) |
