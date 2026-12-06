# Hauling › Loop (issue #7136)

Source: `src/mockups/HaulingLoop.stories.tsx` (`mockups-haulingloop--*`). Sample data; the ticket text wins over the picture.

New components: Trip shape switch + hub chips (`SegmentedControl` and `FilterChip`), Loop leg list (`DataTable`), Lane scan progress (`ProgressBar`). The rail is the existing `HaulingTripRail`; its body stands in for today's Trip Plan list. Today's Hauling: story `pages-market-hauling--hauling`.

| State | Screenshot |
|---|---|
| Loop, four hubs, leg 2 open in the rail | ![](loop-1440.png) |
| Same, phone (390): no rail; a leg row opens the Trip Plan in a slide-over | ![](loop-390.png) |
| First load: one progress line across every one-way lane | ![](loading-1440.png) |
| No Current System: starts and ends at the first chosen hub | ![](no-location-1440.png) |
