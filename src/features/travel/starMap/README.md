# Star Map (Travel › Map)

Scope: `docs/context/decisions/20261201-150551-star-map-is-a-travel-tab-over-the.md`.
Mockup: `src/mockups/StarMap*` (deleted by the final PR; never import from it).

## What is where

| Part                                                       | File                                                                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Tab, link state (`?colorBy=&system=`)                      | `StarMapTab.tsx`                                                                                 |
| Canvas, camera, gestures, keys, zoom stack                 | `StarMap.tsx`                                                                                    |
| Drawing (one canvas, per frame)                            | `starMapRender.ts`                                                                               |
| Layout + gate graph (pure)                                 | `src/engine/starMap/model.ts`, loaded by `useStarMapModel.ts`                                    |
| Camera maths, labels, hit test, count scale (pure, tested) | `src/engine/starMap/`                                                                            |
| Baked data                                                 | `public/data/market/starMap.json`, `stationServices.json` (`loadStarMap`, `loadStationServices`) |
| Story and perf harness                                     | `StarMap.stories.tsx` (`travel/StarMap`)                                                         |

## Seams for Phase 2

Each folder is discovered with `import.meta.glob`. Add a file; do not edit a list.

### Color by layers: `layers/*Layer.ts`

Default-export `defineLayer<V>({...})` (`layers/types.ts`, type `MapLayer<V>`):

- `id` (the `colorBy` link value), `order` (Select order), `labelKey` (i18n).
- `useData(): LayerData<V>`: a hook, `{ values: ReadonlyMap<systemId, V>, fetchedAt, status, retry? }`.
  Return a **stable object** (memoise it), or the map re-prepares every render.
  It runs in `LayerFeed`, keyed by layer id, so it may call any hook.
- `dot(system, value): DotStyle`: `{ fill, r, ring?, arc?, glow? }`. `glow` is for the
  top two buckets only (sprite, not `shadowBlur`).
- `figure?(system, value)`: the text printed after the name (§7), with an optional colour.
- `heat?(system, value): { color, step } | null`: count layers only; the map bakes the
  heat cloud from it.
- `regionTint?(data, systems): Map<regionId, colour>`: Sov holder's influence map.
- `legend(data, t): LegendEntry[]` and `ageNote?(data, t)`.

While `status` is not `ready` the map draws grey dots and the legend says so.
Count layers use `src/engine/starMap/countScale.ts`: `JUMP_BUCKETS`, `NPC_KILL_BUCKETS`,
`SHIP_KILL_BUCKETS`, `bucketOf(value, buckets)`, `COUNT_STEPS`. See `securityLayer.ts`
and the sample count layer in `StarMap.stories.tsx`.

### Overlays: `overlays/*Overlay.tsx`

Default-export a component (rendered inside the map, no props). It reads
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
  " · note" after a name (a hole exit's hub).
- `focusIds?`: keep these bright and step the rest back (Jump Drive Range).
- `fitIds?`: the map opens fitted to these, and Fit returns to them (the trip).
- `hitTargets?(view)`: `{ x, y, radius, onHit }`, checked before systems on a tap.
- `legend?`: entries for the legend's lower row.

Route primitives (`overlays/routeDrawing.ts`): `drawRoute(ctx, pts)` (casing, line,
chevrons), `drawRoadCasing`, `drawRoadLine(ctx, pts, color?, dash?)` (Ansiblex is dashed),
`drawChevrons`, `drawStopDisc(ctx, x, y, label)`, pure `chevronMarks`.
Character portraits: draw them on the canvas (`drawImage`); there is no HTML layer.
An overlay may also render HTML inside the map root (the trip chip, top left).

The trip is Route Safety's, planned once. `StarMapTab` calls `useTripParams` /
`useTripRoute` (`../useTripRoute.ts`: the same link, the same route state, so an edit in
either tab shows in the other) and hands it down as `MapTrip` (`starMapContext.ts`:
`params`, `setParams`, `fromId`, `stopRefs`, `stops`, `state`). Overlays read
`useStarMap().trip` (null in the stories); panel sections get `trip` in
`PanelSectionProps`. Never call `useTripRoute` again under the map: it replans the trip.
`overlays/tripSegments.ts` turns the legs into gate, hole, bridge and jump lines (a Thera
jump bridges exit to exit; Thera has no map position).

### System panel: `panel/*Section.tsx`

Default-export a component taking `PanelSectionProps` (`{ system, model, layer, data, trip }`;
`layer` is the chosen Color by) and export `const order = <n>`. The `SlideOver` sits
outside `StarMap`, so a section never calls `useStarMap()`. Orders: action tiles 10,
fact strip 20, Gate kills 30, In this system 40, Jump Drive Range row 45, link rows 50. Sections stack in order inside both shells in `panel/SystemPanel.tsx`:
`SystemSlideOver` (non-modal `SlideOver`, `lg` up) and `SystemDrawer` (fixed half-height,
in the map, below `lg`; the camera centres the selected system in the half above it).
The shell header holds the name and "security · region · constellation". Tiles, facts,
Gate kills and link rows are sections.

## Speed

Drawing reads the camera from a ref and redraws on `requestAnimationFrame`; React only
re-renders for size, selection, layer and overlay changes.

- Regions, gate links, clouds, `drawUnder` overlays, glows, dots and rings render into an
  offscreen static bitmap with a 200 px margin (`renderFrame` in `starMapRender.ts`). A
  pan inside the margin, a hover or a label change only blits it. While a wheel, pinch
  or fly-to is under way the bitmap is scaled (up to 3×, nearest-neighbour) and a full redraw follows 150 ms
  after the camera stops. Selection, `draw` overlays and labels draw fresh every frame.
- Dots batch into one path per colour. Region shapes are a baked bitmap far out and
  pre-mixed opaque circles close in. Heat clouds and glows are pre-rendered sprites.
  Label widths are cached and labels place on a grid.
- Measure with `Emulation.setCPUThrottlingRate` 6× in headless Chromium against the
  `travel/StarMap` stories, timing draw-to-draw intervals during continuous input.
