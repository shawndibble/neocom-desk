# Travel › Map (Star Map)

Open choices settled by Shawn (tablet drawer, sov top ten, fixed phone drawer); the rest awaits review. Grilling session, no issue (scope: `docs/context/decisions/20261201-150551-star-map-is-a-travel-tab-over-the.md`; terms: **Star Map**, **Color by**, **Gate kills**, **Find nearest**, **Jump Drive Range** in `GLOSSARY.md`).

Stories: `src/mockups/StarMap.stories.tsx` (title `mockups/StarMap`). Ids are `mockups-starmap--<story>`: `trip`, `no-trip`, `universe`, `system-panel`, `avoided-system`, `thera-hole`, `ansiblex-lines`, `color-by-sov`, `color-by-kills`, `color-by-npc-kills`, `color-by-jumps`, `color-by-incursions`, `color-by-faction-warfare`, `cloud-jumps`, `cloud-kills`, `stale-layer`, `loading-layer`, `jump-drive-range` and `find-nearest-open`. Phone twins: `trip-phone`, `system-panel-phone`, `find-nearest-phone` and `jump-drive-range-phone`.

**The map uses real data. The layers use sample data.** All 5,485 systems with a `position2D` and all 6,991 stargate links come from SDE build 3698585 (`src/mockups/starMapFixture.json`, baked from the CCP JSONL zip plus `public/data/market/jumps.json`). The 75 systems in Jump Drive Range are also real: within 7.0 LY of Tama, high-sec left out. Kills, jumps, sov holders (one per constellation, usually the region's main holder, in blocks by map sector; NPC nullsec and a few constellations hold none), faction warfare, incursions, stations, holes and Ansiblex are invented, seeded from each system's id. Jump Drive Range is worked out live from the baked light-year positions for the chosen ship class. The route is a high-sec shortest path on the real graph that skips the avoided systems. The stories pan, zoom and select for real, and every control works on story state: Add stop, Remove stop, Set start and Avoid replan the trip on the real graph, Jump Drive Range from here toggles the range (ship class in its chip, Clear range), and Waypoint and Edit on Route show a toast instead of leaving the story. No ESI calls.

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
| System panel with Gate kills, bold gate links (1440 / 1280 / 768 drawer) | ![](system-panel-1440.png) ![](system-panel-1280.png) ![](system-panel-768.png) |
| Avoided system, Color by Ship and pod kills | ![](avoided-system-1440.png) |
| Thera hole exit | ![](thera-hole-1440.png) |
| Ansiblex lines over Sov holder | ![](ansiblex-lines-1440.png) |
| Sov holder | ![](color-by-sov-1440.png) |
| Ship and pod kills | ![](color-by-kills-1440.png) |
| NPC kills | ![](color-by-npc-kills-1440.png) |
| Jumps | ![](color-by-jumps-1440.png) |
| Incursions | ![](color-by-incursions-1440.png) |
| Faction warfare | ![](color-by-faction-warfare-1440.png) |
| Heat cloud at universe zoom, Jumps | ![](cloud-jumps-1440.png) |
| Heat cloud at universe zoom, Ship and pod kills | ![](cloud-kills-1440.png) |
| A layer two hours stale, refreshing | ![](stale-layer-1440.png) |
| A layer still loading | ![](loading-layer-1440.png) |
| Jump Drive Range from Tama, ship class in the chip | ![](jump-drive-range-1440.png) |
| Find nearest: a station with a Clone bay | ![](find-nearest-open-1440.png) |
| Phone: trip, system panel, Find nearest, Jump Drive Range | ![](trip-phone-390.png) ![](system-panel-phone-390.png) ![](find-nearest-phone-390.png) ![](jump-drive-range-phone-390.png) |

## New components in this mockup

- **StarMap:** the canvas map, its camera, the zoom stack and the trip chip.
- **MapSearch.**
- **The Color by select.**
- **FindNearest:** a popover.
- **MapLegend.**
- **SystemPanel:** a `SlideOver` body from `lg` up, `SystemDrawer` below.
- **ActionTile.**
- **SystemLinkRows.**
- **JumpDriveChip:** with a ship-class select and Clear range.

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

### Marks

Layer colours are under "Colours by layer" below.

- **Overlays:**
  - The trip is a 3.5 px `accent` line. Its stops are numbered discs, S, 1, 2.
  - An avoided system has a `danger` ring with a slash. The slash is the signal that does not rely on colour.
  - A Thera or Turnur hole exit has a dashed ring, and its label adds "· Thera".
  - Ansiblex is a dashed `accent` line.
  - Gate kills is a `warning` triangle.
  - There is no game-art exception, unlike the Ship Tree.

### Map polish (DESIGN.md §1 "Star Map canvas")

- **Gate links in three strengths:** inside a constellation faintest, between constellations stronger, between regions a muted blue. Long cross-region links draw at the back at low alpha, so the old spider web is gone.
- **Region shapes:** a soft padded union of each region's systems. Zoomed out, the region name shows as a faint watermark. Under Sov holder each shape takes its main holder's hue (top ten, else gray), which turns the map into an influence map.
- **Label halo:** every label has a dark stroke in the map background colour.
- **Road-style route:** a dark casing under the accent line, direction chevrons every 70 px, and numbered stop discs with a dark edge. The casing keeps the route apart from the blue count step.
- **Rings:** trade hubs always get a thin ring. Zoomed in (z ≥ 0.5), systems with NPC stations get one too. Plain systems stay small dots.
- **Fly-to:** search, Find nearest, a map click and Fit fly the camera over 350 ms, eased in and out. The zoom never drops below the current one. Under `prefers-reduced-motion` it snaps.
- **Glow:** only the top two buckets of a count layer glow (`shadowBlur` in the dot's colour).
- **Heat cloud:** at far zoom (z ≤ 0.1) the count layers are soft clouds in the count scale's colours. They cross-fade to dots by z = 0.22. Each cloud is baked once per layer to a 1024 px offscreen canvas, so a frame only scales one image.
- **Speed after the polish:** desktop Chromium, full density, 60 wheel steps per view. Each step waits two frames (2 rAF). Before the polish: median 16.7 ms, worst 23–31 ms. After: median 16.7 ms on every view. Worst: trip 25.8 ms, universe 29.0 ms and NPC-kills cloud 32.7 ms. The first story in a fresh browser had one cold step of 122–136 ms (JIT and fonts warming up); the same view run again had none. Not measured on a phone.

### Toolbar and map controls

- **Toolbar:** the search, the labelled Color by select (a tier-1 scope control) and Find nearest.
  - Find nearest is a text button with a caret from `md` up, and an icon below `md`.
  - Data age is the page's `DataAgeBadge`, plus a line in the legend for each layer.
- **Map controls:** zoom in, zoom out and Fit, stacked at the map's bottom right.
  - The arrow keys pan and the + and − keys zoom.
  - The map is `role="application"`, and its name says how to move it.
  - Search and Find nearest are the keyboard way to pick a system.
- **Trip chip:** at the map's top left. It shows the stops and the jump count, with an "Edit on Route" link. While Jump Drive Range is on, a chip takes its place, with a ship-class select (Jump freighter; Carrier, dread, FAX; Black ops; Supercarrier, titan) and Clear range. In the story, Edit on Route shows a toast; built, it is a link to `/travel/route` with the trip.
- **Legend:** inline under the map from `md` up. The §6c cue table says "the map, with room beside its canvas, keeps its legend inline". On a phone it is a Legend button at the map's top right.

### System panel

- **Where it opens:** a non-modal `SlideOver` from `lg` up, so the map stays live beside it. Below `lg` (tablet and phone) it is a fixed half-height drawer inside the map, and a system picked by search or Find nearest centres in the half above it.
- **Header:** the system name, then its security figure and "region · constellation", and a close button.
- **Action tiles** (new `ActionTile`, after the Apple Maps place sheet): four equal tiles in one row at every width, an icon above a visible label, at least 56 px tall.
  - Add stop is the one primary (filled `accent`); on a stop it reads Remove stop.
  - Set start, Waypoint (set destination in game; its accessible name says so in full) and Avoid are tinted `panel-2` with no outline.
  - Avoid is a toggle (`aria-pressed`): pressed, it reads Avoided and turns `danger`-tinted. The word, not the colour, says the state.
- **Fact strip:** caption over figure, four across (two by two on a phone): Jumps from you, the active Color by figure, then ship kills, jumps or sov holder.
- **Then** Gate kills (a `warning` `Well`) and what is in the system.
- **Link rows** (new `SystemLinkRows`), a leading icon on each:
  - Jump Drive Range from here, a row with a trailing `Checkbox`.
  - Show info, a trailing `CaretRight`: it opens a view.
  - zKillboard and DOTLAN, a trailing `Icon.External` with the hidden "(opens in a new tab)".
- **No ⋮.**

### Selection on the map

- The selected system's gate links draw bold and bright. Every neighbour is named with its Color by figure, even where the label pass would skip it, and the selected name is placed first.
- The rest of the map steps back: other dots to 45%, other lines dimmer.
- Clicking empty space clears the selection.

### Colours by layer (DESIGN.md §1, "Star Map count scale" and "Star Map categorical layers")

- **Count layers** (Jumps, NPC kills, ship and pod kills) share one stepped scale: gray 0, blue, yellow, orange, red the extreme, with OKLCH blends in between. The blue→yellow middle is lifted toward a warm white so it is never a muddy green.
  - Jumps: 0, 1–9, 10–49, 50–99, 100–149, 150–299, 300–499, 500–999, 1000+.
  - NPC kills: 0, 1–9, 10–49, 50–99, 100–199, 200–299, 300–499, 500–799, 800+.
  - Ship and pod kills: 0, 1–2, 3–5, 6–9, 10+, plus a red ring for any pod kill.
  - The dot grows a step per bucket.
- **Security:** the game's scale, one legend swatch per band.
- **Sov holder:** the ten largest holders each in its own hue (no red; closest pair ΔE 31), every other alliance one gray "Other alliance", and no sov an empty ring.
- **Faction warfare:** one hue per faction; contested is a ring filled in quarters plus the printed %.
- **Incursions:** one colour per role (Staging, Vanguard, Assault, Headquarters); the rest faint gray.
- **Legend:** the title names the layer, with one swatch per step or category and its range or name.
- **Differs from Route Safety:** on the map, 1–2 kills is the scale's blue. Route Safety keeps Kill heat's pale yellow.

## Settled choices

1. **Tablet panel:** the bottom drawer below `lg`, and the `SlideOver` from `lg` up.
2. **Sov colours:** the top ten holders get a hue, every other alliance is gray "Other alliance", and the panel names it.
3. **Phone drawer:** a fixed half height that scrolls inside.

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
