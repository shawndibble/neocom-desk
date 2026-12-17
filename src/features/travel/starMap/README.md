# Star Map (Travel › Map)

Scope: `docs/context/decisions/20261201-150551-star-map-is-a-travel-tab-over-the.md`.

## What is where

| Part                                                                             | File                                                                                                |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Tab, link state (`?colorBy=&system=&region=&view=&follow=`)                      | `StarMapTab.tsx`                                                                                    |
| Public link `/share/map` (logged out; signed-in pilots redirect to Travel › Map) | `PublicStarMap.tsx`, `mapLink.ts` (Copy public link), `mapParams.ts`, `panel/publicRegistry.ts`     |
| Follow: toolbar `Select`, progress strip, 5 s location poll                      | `follow/Follow.tsx` (`followProgress` in `src/engine/starMap/follow.ts`, `liveLocation.ts`)         |
| Search: a system selects it, a region opens its region view                      | `MapSearch.tsx`                                                                                     |
| Canvas, camera, gestures, keys, zoom stack                                       | `StarMap.tsx`                                                                                       |
| Drawing (one canvas, per frame): blit cache, selection, labels                   | `starMapRender.ts` (`blitPlan` in `src/engine/starMap/blitPlan.ts`), `mapStatic.ts`, `mapLabels.ts` |
| Baked bitmaps (layer dots, clouds, regions)                                      | `mapBake.ts`                                                                                        |
| Canvas colours, font, `halo`, `circlesPath`, `fillSquares`                       | `canvasKit.ts`                                                                                      |
| Layout + gate graph (pure)                                                       | `src/engine/starMap/model.ts`, loaded by `useStarMapModel.ts`                                       |
| Camera maths, labels, hit test, count scale (pure, tested)                       | `src/engine/starMap/`                                                                               |
| Baked data                                                                       | `public/data/market/starMap.json`, `stationServices.json` (`loadStarMap`, `loadStationServices`)    |
| Story and perf harness                                                           | `StarMap.stories.tsx` (`travel/StarMap`)                                                            |

## Region view

`?region=<id>` draws one region alone (`regionModel` in `src/engine/starMap/regionLayout.ts`):
its systems start from their `position2D` places, fitted to a 1000-unit frame, then pushed
apart until no two sit closer than `REGION_GAP`. Pure and memoised per model and region;
`StarMap` remounts (`key`) so the camera fits the new frame. Gates leaving the region are not
drawn. A search pick of a region, or a click on a region name on the map, opens it; "‹ New
Eden" leaves it. Picking a system in another region switches to that region. Search, Find
nearest and the panel keep the full model.

## 3D view

`?view=3d` (New Eden only; a region view is always flat). `StarMap` loads
`systemPositions.json` (light years, the Jump Drive Range's file) the first time 3D is asked
for and builds an `Orbit` (`src/engine/starMap/orbit.ts`): a copy of the model whose system and
region x/y `placeOrbit` rewrites for a `Pose` (`slide` flat→true, `tilt`, `yaw`), orthographic,
fitted to the same `size` frame. The pose lives in a ref, like the camera; each placement keeps
the selected system (or the one nearest the centre) still on screen and hands the renderer a
new `DepthFrame` (depth band per system, alpha and size per band), which is also in the blit
cache key. Everything else (overlays, labels, hit test, Fit) reads the placed x/y unchanged.
The switch is `switchPose`: open = slide then tilt, close = untilt then slide, 900 ms.

3D drops what is baked from flat positions: heat clouds, region shading and the Sov
influence tint. They fade out as the systems slide (`DepthFrame.slide`), and the layer is
prepared once from the flat model for both views. Glows, dots, layers, the selection,
overlays and the panel all work.

## Marked area

`?area=<systemId>&areaJumps=<1-5>` (`area/useMarkedArea.ts`, default radius 2). The system
menu and the panel's ⋮ carry a "Mark area" submenu (Off, 1–5 jumps). `areaSystems` in
`src/engine/starMap/markedArea.ts` walks the full model's stargate `neighbours` (so a region
view still rings the whole area); `markedAreaOverlay.tsx` (order 35, so a Jump Drive Range's
`focusIds` wins) draws each system as a violet-ringed disc with the layer's badge inside
(`MapView.badgeOf`; `figureInDotIds` keeps `mapLabels` from repeating it beside the name), frames
the camera on it (`fitIds`) and names it in the legend. Copy public link carries the area.

## Numbers in the circles

A layer's `badge(system, value)` is the short figure that fits inside a circle (counts,
security, cost index; `prepareLayer` keeps it only once the feed is ready). From
`BADGE_MIN_SCALE` zoom, `drawMapBadges` in `mapLabels.ts` draws every visible system with a
badge as a disc ringed in its layer colour with the number inside (`canvasKit.drawBadge`), and the
label drops its figure.

## Follow

`?follow=<characterId>` (only a Character whose token has the location scope; anything else
reads as off). `FollowStrip` renders over the map while it is set and polls that one
Character with `useWindowedLoad` every 5 s (the shared ticker stops while the page is hidden);
`liveSystemId` (`liveLocation.ts`, shared with the Characters overlay) holds a position for
5 min when the read fell back to the cache. Each new system calls `flyTo`, which marks the
camera as aimed so a trip Fit or resize doesn't pull it back. `StarMap`'s `onUserMove` fires on
a pan, zoom, turn or Fit and pauses following until Resume; a selected system also holds the
camera. The strip hides the trip chip (`tripOverlay` checks for the `follow` frame) and hides
itself under a Jump Drive Range. Progress is `followProgress(rows,
stopIndexes, systemId, after)`; the next three systems' gate kills reuse `useGateKills`, whose
loaders are already cached for the trip.

The newest group of linked kills near the trip (`LinkedKillsMapLine`, `../LinkedKills.tsx`, over
`useLinkedKills`) is one truncated line in whichever box shows: the trip chip, or this strip
while Follow is on. Route Safety shows up to three under its route strip.

## Seams for Phase 2

Each folder is discovered with `import.meta.glob`. Add a file; do not edit a list.

### Color by layers: `layers/*Layer.ts`

Default-export `defineLayer<V>({...})` (`layers/types.ts`, type `MapLayer<V>`):

- `id` (the `colorBy` link value), `order` (Select order), `labelKey` (i18n).
- `load(): Promise<Feed<V>>`: `{ values: ReadonlyMap<systemId, V>, fetchedAt }`. `StarMapTab` loads it
  with `useLayerFeed(layer)` (keyed by layer id), which hands the map a stable
  `LayerData<V>` (`status`, `retry?`). Game data needs no fetch: `load: NO_FEED` (`layers/plain.ts`).
  The count layers (Ship + pod kills, NPC kills, Jumps) are `countLayer({ id, order, labelKey, buckets, pick, count, pods? })`
  in `layers/layerParts.ts`; a global ESI read is `loadGlobalCached(cacheKey, endpoint)`.
  The cost index layers (Manufacturing cost index, Reaction cost index) are `costIndexLayer(id, order)` in
  `layers/costIndex.ts`; their panel line is `panel/costIndexSection.tsx`. The NPC station manufacturing fee layer
  (`npcJobFeeLayer(order)`, same file) colours systems with an NPC industry station by the whole job fee
  as a share of EIV, and has no panel line.
- `dot(system, value): DotStyle`: `{ fill, r, ring?, arc?, glow? }`. `glow` is for the
  top two buckets only (sprite, not `shadowBlur`).
- `figure?(system, value)`: the text printed after the name (§7), with an optional colour.
- `heat?(system, value): { color, step } | null`: count layers only; the map bakes the
  heat cloud from it.
- `regionTint?(data, systems): Map<regionId, colour>`: Sov holder's influence map.
- `legend(data, t): LegendEntry[]` and `ageNote?(data, t, now)`. A `LegendEntry` is a dot,
  a ring (`ring`) or the warning triangle (`warn`, Gate kills).
- `legendKey?(value)`: opts the layer into a filtering legend. Each `LegendEntry` with a
  `key` becomes a toggle, and `withHidden` (from `useColorBy`) drops every system whose
  value maps to a hidden key to the faint dot, with no figure or heat, and reruns
  `regionTint` on the shown values only (Sov: each region takes the main holder among
  the alliances still shown). Sov holder uses it; the hidden set resets when the layer
  changes.

While `status` is not `ready` the map draws grey dots. The legend says it is loading; a failed layer says so in the toolbar, with its Retry. `useLayerFeed` reloads each `STALE_AFTER.default` window (`useWindowedLoad`) and keeps the last values on screen while it does; a failed refresh still shows the cached values, because `loadWithCache` falls back to its stored row.
Count layers use `src/engine/starMap/countScale.ts`: `JUMP_BUCKETS`, `NPC_KILL_BUCKETS`,
`SHIP_KILL_BUCKETS`, `bucketOf(value, buckets)`, `COUNT_STEPS`. See `securityLayer.ts`
and the sample count layer in `StarMap.stories.tsx`.

### Overlays: `overlays/*Overlay.tsx`

Default-export a component (rendered inside the map, no props) and export `const order = <n>` (render order, and the frame's draw order). It reads
`useStarMap()` (`starMapContext.ts`: `model`, `selectedId`, `trip`, `overlays`, `select`, `flyTo`)
and any app hook, then registers a memoised frame with `useMapOverlay(frame)`.
`OverlayFrame` (`overlays/types.ts`):

- `id`, `order` (draw order, low first).
- `drawUnder?(view)` draws after gate links and clouds, under the dots (the route line);
  `draw?(view)` draws over the dots and under the labels (stop discs, rings, marks).
  Both get `view: MapView`: `view.ctx`, `size`, `camera`, `model`, `selectedId`,
  `toScreen(systemId)`. The context is saved and restored around each call.
- `labelIds?`: systems always named (stops, Characters, hole exits, the JDR origin).
  `labelGap?` pushes those labels right, clear of a disc or ring; `labelNotes?` adds
  " · note" after a name (a hole exit's hub). `focusNotes?` adds it only while that system
  is hovered or selected; if that longer label fits nowhere, the bare name is drawn instead (the first line of the pilot's own system note).
- `focusIds?`: keep these bright and step the rest back. One owner: Jump Drive Range
  while a range is on. The renderer takes the first frame in `order` that sets it, so a
  second overlay setting it would silently lose to JDR (30) or win over a later one. The
  trip never sets it: it sets `fitIds` and `labelIds`, and focus would turn off the
  selection's own step-back whenever a trip exists.
- `zoomLabelIds?`: systems named ahead of the other plain names when there is room for
  names (`labelOrder` in `src/engine/starMap/labels.ts`); never bold, never forced when
  zoomed out. Jump Drive Range puts its lit systems here.
- `fitIds?`: the map opens fitted to these, and Fit returns to them (the trip).
- `legend?`: entries for the legend's lower row.

Route primitives (`overlays/routeDrawing.ts`): `drawRoadCasing`, `drawRoadLine(ctx, pts, color?, dash?)` (Ansiblex is dashed),
`drawChevrons`, `drawStopDisc(ctx, x, y, label, scale?)`, pure `chevronMarks`.
Character portraits: draw them on the canvas (`drawImage`); there is no HTML layer.
An overlay may also render HTML inside the map root (the trip chip, top left).

The trip is Route Safety's, planned once. `StarMapTab` calls `useTripParams` /
`useTripRoute` (`../useTripRoute.ts`: the same link, the same route state, so an edit in
either tab shows in the other) and hands it down as `MapTrip`, built once by `mapTrip` (`starMapContext.ts`:
`fromId`, `stops`, `stopRefs`, `legs`, `rows`, `stopIndexes`, `jumps`, `setStops`, `setStart`, `setJumpPlan`). Overlays read
`useStarMap().trip` (null in the stories); panel sections get `trip` in
`PanelSectionProps`. Never call `useTripRoute` again under the map: it replans the trip.
While a Jump Drive Range is on, its banner (`jumpDrive/JumpDriveChip.tsx`) takes the trip
chip's place. "Jump here" (system menu, panel tile) chains hops in `jumpDrive/jumpDriveStore.ts`
(`startId`, `originId`, `hops`, `lit`); the chip lists them (`JumpPlan.tsx`, figures from
`hopFigures` over `jumpWayFacts`), and Send calls `trip.setJumpPlan`, every leg pinned `jump`.
`overlays/tripSegments.ts` turns the legs into gate, hole, bridge and jump lines (a Thera
jump bridges exit to exit; Thera has no map position).

### System panel: `panel/*Section.tsx`

Default-export a component taking `PanelSectionProps` (`{ system, model, layer, data, trip }`;
`layer` is the chosen Color by) and export `const order = <n>`. The `SlideOver` sits
outside `StarMap`, so a section never calls `useStarMap()`. Orders: action tiles 10,
fact strip 20, the pilot's system note (`systemNoteSection.tsx`, a `Well` with Edit, nothing
without a note) 21, Yours here 22 (a `Disclosure`, open at first; its last row is the nearest
pilot, `nearestPilot.tsx`, which is not a section), Cheaper nearby (cost index layers) 25,
Gate kills 30, Stations 40 (`contentsSection.tsx`: the Trade Hub / Incursion / hole pills, then a
`Disclosure` folded above `STATIONS_FOLD_AFTER` stations, with one `FilterChip` per service
present; `serviceCounts` and `stationsOffering` in `src/engine/starMap/stationServices.ts`). Only
files named `*Section.tsx` are sections; name a helper anything else. The header's system name
and each station name are `PlaceLink`s to Place Info (the system's or station's contents).
Sections stack in order inside both shells in `panel/SystemPanel.tsx`: `SystemSlideOver`
(non-modal `SlideOver`, `lg` up) and `SystemDrawer` (fixed half-height, in the map, below `lg`;
the camera centres the selected system in the half above it). The shell header holds the name,
"security · region · constellation" and the ⋮ More actions (`panel/SystemMoreMenu.tsx`): note,
Add note (only without a note), Jump Drive Range from here, zKillboard, DOTLAN. Its items are the
right-click `SystemMenu`'s own components (`systemMenuItems.tsx`).

## Speed

Drawing reads the camera from a ref and redraws on `requestAnimationFrame`; React only
re-renders for size, selection, layer and overlay changes.

- In 3D a frame whose pose moved (turn or switch) draws straight to the screen, skipping the
  cached bitmap, and draws dots of radius 2.5 px or less as squares (`fillSquares`). The first
  still frame rebuilds the cache with round dots.
- Regions, gate links, clouds, `drawUnder` overlays, glows, dots and rings render into an
  offscreen static bitmap with a 200 px margin (`renderFrame` in `starMapRender.ts`, which bitmap to reuse decided by `blitPlan`). A
  pan inside the margin, a hover or a label change only blits it. While a wheel, pinch
  or fly-to is under way the bitmap is scaled (up to 3×, nearest-neighbour) and a full redraw follows 150 ms
  after the camera stops. Selection, `draw` overlays and labels draw fresh every frame.
- Dots batch into one path per colour. Region shapes are a baked bitmap that fades out
  as you zoom in (no disc round each dot close in). Heat clouds and glows are pre-rendered sprites.
  Label widths are cached and labels place on a grid.
- Measure with `Emulation.setCPUThrottlingRate` 6× in headless Chromium against the
  `travel/StarMap` stories, timing draw-to-draw intervals during continuous input.

## Jump Drive Range

`jumpDrive/useJumpDriveSetup.ts` loads only while a range is on: `shipMass.json` (its own
`useKeyedLoad`, so a failure shows Retry) and the active Character's trained Jump Drive
Calibration (`loadCorrectedSkills`). Unknown skills (no Character, no skills data, a
failed read) assume V and the banner says "JDC V assumed". When Route Safety's ship has a
jump drive, the picker's first item is that hull ("Your Bane") and the range is the hull's
own; otherwise the class defaults to the ship's class. A class the pilot picks wins. The
trip planner's `useRouteJump` still reads `shipMass.json` on every Map open; that is Route
Safety's, left as it is.

While a range is on, the overlay also rings each lit system with a **Dock** for the chosen class
(or the route hull) in `TEXT`, with its own legend entry: `useDockPlaces` from
`features/route/routeDocks.ts` and `docksBySystem` from `src/engine/route/docks.ts`, the same
places Route Safety marks.

The trip overlay draws the same ring around each jump landing where the route ship can dock
(`useRouteDocks`), and the system panel's contents section lists the known structures in the
system (`useDockPlaces`) under its Stations list.

Classes leave out hulls whose range differs from the class: Lancer dreads (group 4594,
4 LY base, 8 LY at V against the class's 7), the Rorqual (883) and group 5120 (3.75 LY).
`jumpDriveClassRangeLy` takes the class's longest range, so adding them would overstate
every carrier, dread and FAX. Those pilots get their true range from the hull item.
