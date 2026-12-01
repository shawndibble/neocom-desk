# Travel › Map (Star Map)

Not chosen yet. Grilling session, no issue (scope: `docs/context/decisions/20261201-150551-star-map-is-a-travel-tab-over-the.md`; terms: **Star Map**, **Color by**, **Gate kills**, **Find nearest**, **Jump Drive Range** in `GLOSSARY.md`).

Stories: `src/mockups/StarMap.stories.tsx` (title `mockups/StarMap`). Ids are `mockups-starmap--<story>`: `trip`, `no-trip`, `universe`, `system-panel`, `avoided-system`, `thera-hole`, `ansiblex-lines`, `color-by-sov`, `color-by-kills`, `color-by-npc-kills`, `color-by-jumps`, `color-by-incursions`, `color-by-faction-warfare`, `stale-layer`, `loading-layer`, `jump-drive-range` and `find-nearest-open`. Phone twins: `trip-phone`, `system-panel-phone`, `find-nearest-phone` and `jump-drive-range-phone`.

**The map uses real data. The layers use sample data.** All 5,485 systems with a `position2D` and all 6,991 stargate links come from SDE build 3698585 (`src/mockups/starMapFixture.json`, baked from the CCP JSONL zip plus `public/data/market/jumps.json`). The 75 systems in Jump Drive Range are also real: within 7.0 LY of Tama, high-sec left out. Kills, jumps, sov holders, faction warfare, incursions, stations, holes and Ansiblex are invented, seeded from each system's id. The route is a high-sec shortest path on the real graph that skips the avoided systems. The stories pan, zoom and select for real, so they can be opened in Storybook to judge how dense the map gets.

## Today vs proposed

| | Today | Proposed |
|---|---|---|
| Seeing the trip | Route Safety is a list of legs and systems. Nothing is drawn on a map. | A **Map** tab between Route and Pilot Lookup. It draws the same trip over New Eden, so a change in one tab shows in the other. |
| Finding a place | You type a system name you already know. | You pan and zoom, search for a system or a region, or use **Find nearest**. Clicking a system lists what is in it. |
| Last-hour activity | Shown only for the systems on the route. | One **Color by** layer at a time, for every system on screen. |
| Capital jumps | Jump-drive legs in Route Safety. | **Jump Drive Range** lights every system in reach. |

| View | Picture |
|---|---|
| Trip, Color by Security (1440) | ![](trip-1440.png) |
| Trip at 1280 / 768 | ![](trip-1280.png) ![](trip-768.png) |
| No trip: centred on the active Character | ![](no-trip-1440.png) |
| All of New Eden: region names only | ![](universe-1440.png) |
| System panel with Gate kills (1440 / 1280 / 768) | ![](system-panel-1440.png) ![](system-panel-1280.png) ![](system-panel-768.png) |
| Avoided system, Color by Ship and pod kills | ![](avoided-system-1440.png) |
| Thera hole exit | ![](thera-hole-1440.png) |
| Ansiblex lines over Sov holder | ![](ansiblex-lines-1440.png) |
| Sov holder | ![](color-by-sov-1440.png) |
| Ship and pod kills | ![](color-by-kills-1440.png) |
| NPC kills | ![](color-by-npc-kills-1440.png) |
| Jumps | ![](color-by-jumps-1440.png) |
| Incursions | ![](color-by-incursions-1440.png) |
| Faction warfare | ![](color-by-faction-warfare-1440.png) |
| A layer two hours stale, refreshing | ![](stale-layer-1440.png) |
| A layer still loading | ![](loading-layer-1440.png) |
| Jump Drive Range from Tama | ![](jump-drive-range-1440.png) |
| Find nearest: a station with a Clone bay | ![](find-nearest-open-1440.png) |
| Phone: trip, system panel, Find nearest, Jump Drive Range | ![](trip-phone-390.png) ![](system-panel-phone-390.png) ![](find-nearest-phone-390.png) ![](jump-drive-range-phone-390.png) |

## New components in this mockup

- **StarMap:** the canvas map, its camera, the zoom stack and the trip chip.
- **MapSearch.**
- **The Color by select.**
- **FindNearest:** a popover.
- **MapLegend.**
- **SystemPanel:** the body of a `SlideOver`.
- **PhoneSystemDrawer.**
- **JumpDriveBanner.**

## Design choices made

### Rendering and performance

- **The map draws on a canvas.** One canvas holds the systems, the lines, the route, the marks and the labels. Only the Character portraits are HTML. There is no HTML node per system.
- **Speed at full density.** The test was 5,485 systems and 6,991 lines in desktop Chromium.
  - Wheel zoom: a median of 16.7 ms per step and a worst case of 26 ms, so each step takes one frame at 60 Hz.
  - Drag: 30 moves took about 300 ms.
  - Not measured: a phone, or a CPU slowed down to phone speed.
- **Camera.** The camera maths follows `mapCamera.ts` (`zoomAround`, `wheelZoomFactor`), and the gestures come from `@use-gesture`, as in the Ship Tree.
  - The Star Map needs a zoom range of about 60×, from all of New Eden on a phone down to a constellation. `mapCamera`'s clamp allows a fixed 12.5×, so it needs min and max parameters.

### Labels

- **Names show whenever there is room, not at a fixed zoom.** This answers the complaint that names vanish when you zoom out.
  - When enough systems are on screen to fit, every name is placed. A name that would overlap one already placed is skipped.
  - When zoomed out further, only region names show.
  - Some systems are always named: trip stops, Characters, the selected and hovered system, hole exits, the Jump Drive Range origin and the Gate kills system. Where two of these clash, the second name moves down a line.
- **Each name carries the current Color by figure:** the security figure, the kill count, NPC kills, jumps or the contested %. Up close, colour is never the only signal (§7). The legend gives the scale at every zoom.

### Colours and marks

- **Security** uses `securityStatusColor`.
- **Ship and pod kills** uses `shipKillHeatColor`, and a dot grows with its count. Any pod kill is red.
- **NPC kills** and **Jumps** each use one hue, from faint to `warning` and from faint to `accent`, and the dot grows with the count.
- **Sov holder** gives each alliance a colour; the legend names ten. **Faction warfare** uses four faction colours. **Incursions** are `danger`.
- **Overlays:**
  - The trip is a 3.5 px `accent` line. Its stops are numbered discs, S, 1, 2.
  - An avoided system has a `danger` ring with a slash. The slash is the signal that does not rely on colour.
  - A Thera or Turnur hole exit has a dashed ring, and its label adds "· Thera".
  - Ansiblex is a dashed `accent` line.
  - Gate kills is a `warning` triangle.
  - There is no game-art exception, unlike the Ship Tree.

### Toolbar and map controls

- **Toolbar:** the search, the labelled Color by select (a tier-1 scope control) and Find nearest.
  - Find nearest is a text button with a caret from `md` up, and an icon below `md`.
  - Data age is the page's `DataAgeBadge`, plus a line in the legend for each layer.
- **Map controls:** zoom in, zoom out and Fit, stacked at the map's bottom right.
  - The arrow keys pan and the + and − keys zoom.
  - The map is `role="application"`, and its name says how to move it.
  - Search and Find nearest are the keyboard way to pick a system.
- **Trip chip:** at the map's top left. It shows the stops and the jump count, with an "Edit on Route" link. While Jump Drive Range is on, a banner takes its place, with Hide range.
- **Legend:** inline under the map from `md` up. The §6c cue table says "the map, with room beside its canvas, keeps its legend inline". On a phone it is a Legend button at the map's top right.

### System panel

- **Where it opens:** in a non-modal `SlideOver` from `md` up, so the map stays live behind it. On a phone it is a half-height drawer inside the map.
- **Actions are buttons in view, and there is no ⋮** (§6c restraint):
  - Add as stop, or Remove stop for a stop. This is the one primary.
  - Set as start.
  - Set waypoint in game, the existing label.
  - Avoid or Stop avoiding.
  - Jump Drive Range from here.
- **Links at the foot:** Show info, zKillboard ↗ and DOTLAN ↗.
- **Gate kills** is a `warning` `Well`. It reads "3 kills within 300 km of the Sivala gate, last 30 min. Your trip leaves by that gate", then "A gate with no kills can still have someone waiting on it".
- **A layer that is stale or loading:**
  - Loading: the dots are grey, and the legend says so. A missing figure is never shown as zero.
  - Stale: an amber "as of 2h ago · refreshing" line.
- **Find nearest** counts jumps from the Current System under the Travel Settings. It finds NPC stations only and lists the five closest. The Current System itself reads "Here".

## Open UI choices

1. **System panel on a tablet.** At 768 px the `SlideOver` covers most of the map.
   - **A:** the bottom drawer below `lg`, and the `SlideOver` from `lg` up.
   - **B:** the `SlideOver` at every width from `md` up, as mocked.
   - **Recommended: A.**
2. **Sov colours with 50 or more real alliances.**
   - **A:** the ten largest holders get a hue, every other alliance is one grey "Other alliance", and the panel names it.
   - **B:** each alliance is hashed into 12 hues, so neighbours can share a colour.
   - **Recommended: A.**
3. **The phone drawer.**
   - **A:** a fixed half-height drawer that scrolls inside, as mocked.
   - **B:** a drawer you drag to any height, like the Compare drawer.
   - **Recommended: A** now. B can come later.

## Build slices, in order

1. **Bake.**
   - Normalised `position2D`, constellations and all region names: a new compact map file, about 420 KB raw, smaller once compacted.
   - Station services from the SDE `stationOperations`, for Find nearest.
   - Add the files to `MAP_FILES` and `bakeWrite`.
2. **Camera.** Give `mapCamera` min and max zoom parameters, then build the `StarMap` canvas in `src/features/travel/starMap/`: drawing, hit test, gestures, keyboard and label placement.
   - Add a `map` entry to `TRAVEL_TABS`, served at `/travel/map`.
   - Put `colorBy` and the selected system in the link.
3. **The trip on the map.**
   - Read the same `from`, `stops` and `pref` link parameters as Route Safety, and the same route state.
   - Draw the legs, including hole jumps and Ansiblex.
   - Add the trip chip.
4. **Color by layers.**
   - Security.
   - Kills, NPC kills and jumps, from the existing `routeSafetyData` cache.
   - Sov, from the existing `/sovereignty/systems` or `/sovereignty/map`.
   - Incursions, from `incursionsData`.
   - Faction warfare, from a new `/fw/systems` endpoint.
   - Show each layer's age.
5. **The system panel.** Wire its actions to what already exists: the stops and from setters, `avoidedSystems`, `setWaypointsInGame`, Show info and the outside links.
6. **Overlays:** avoided systems, hole exits and Ansiblex lines.
7. **Gate kills**, for route systems and the selected system only:
   - Read zKillboard's last 30 minutes.
   - Fetch each ESI killmail's position and match it to `gates.json` within 300 km.
8. **Find nearest.**
   - A pure engine function over the local graph under the Jump Basis, written test-first.
   - Five kinds, with the popover.
9. **Jump Drive Range.** Reuse `jumpDrive.ts` and the pilot's Jump Drive Calibration, and add the banner.
10. **Phone.** The drawer, the Legend button and the compact Find nearest, then an e2e smoke test of the tab.
11. **DESIGN.md §6c.** Add the map cues: the avoided ring with its slash, the hole ring, the Gate kills triangle and the map's zoom stack.
