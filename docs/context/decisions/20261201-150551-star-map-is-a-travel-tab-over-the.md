# Scope decisions — Star Map is a Travel tab over the Route Safety trip

_Recorded 2026-12-01._

- **The Star Map is a second view of the Route Safety trip, not its own planner.**
  Stops, legs, Route Preference and Avoided Systems are the ones Route Safety
  uses; clicking a system on the map edits that trip. It also helps a pilot find
  places they did not know about. It rules out a separate map route that could
  disagree with Route Safety's.
- **Systems use the SDE's `position2D`, the game's own 2D layout.** Lines cross
  less than a top-down view of the 3D positions. It is one global layout (no two
  regions' boxes overlap by half) covering all 5,485 K-space, Pochven and
  Zarzakh systems; only J-space and the 11xxxxxx+ regions lack it. Jump Drive Range still measures
  real light-years from `position`.
- **One zoomable map, like the Ship Tree.** Far out shows region names and
  colours; close in shows system names and figures. No region-by-region pages;
  a search jumps to a region or system. (Replaced by `20261202-172541`: a Region
  view in the same tab.)
- **No J-space.** Wormhole systems have no gates and no 2D layout, and a chain map
  needs shared live data. Thera and Turnur appear only as Hole jump lines.
- **Traffic and kills are last-hour only.** ESI's free last-hour reports; no
  stored history, which would mean an hourly server write.
- **Gate kills are stated, never called a camp.** Conditions, never verdicts
  holds: a count, a distance and an age.
- **Works on phones.** Pinch to zoom, tap a system, a panel slides up.
- **One Color by at a time.** Security, sov holder, ship and pod kills, NPC
  kills, jumps, Incursions, faction warfare. Two colour layers at once read as
  mud. Route, Characters, Hole jump lines, Ansiblex lines (this device's list)
  and Avoided Systems always draw on top.
- **Sov colours are per alliance, not per coalition.** A coalition list is kept
  by hand and goes stale; a wrong one is worse than none. A legend names the
  ten largest holders.
- **Every Character shows at its Current System.**
- **Jump Drive Range is in the first version.** The jump-drive maths already
  exists in `src/engine/route`.
- **Find nearest is in the first version.** It finds the nearest trade hub,
  high-sec system, NPC station with a chosen service (clone bay, repair,
  fitting, reprocessing, insurance), Incursion, or Thera / Turnur hole, counted
  under the Jump Basis. Faction warfare systems and mission agents wait: they
  need standings and faction rules. Station services are a new SDE bake.
- **A clicked system opens a panel.** It lists what is in the system, and acts
  on it: set as start, add as stop, avoid or stop avoiding, set destination in
  game, show Jump Drive Range from here, and outside links to zKillboard and
  DOTLAN. Where each action sits is the UI pass's call (DESIGN.md
  §6c).
- **Gate kills are looked up only for trip systems and the selected system.**
  zKillboard returns full killmails with positions, but reads go one region per
  request, and placing a kill at a gate needs one ESI stargate call per gate
  (cached). Checking every visible system would fan out across regions and gates
  on each pan.
- **Security keeps EVE's own colours, with the figure shown when zoomed in.**
  The figure is what makes it readable without colour. The legend shows one
  swatch per band (1.0 to 0.1, then 0.0 and below).
- **The map refreshes itself when a layer's data goes stale, and shows each
  layer's age.** It opens fitted to the trip, or centred on the active Character
  when there is none. The link carries Color by and the selected system.
- **The system panel is a `SlideOver` from `lg` up and a fixed half-height
  bottom drawer below `lg`.** At tablet width a side panel covers most of the
  map; the drawer keeps the top half live. The drawer does not resize by drag.
- **The panel leads with four action tiles in one row at every width:** Add
  stop (the one primary; Remove stop on a stop), Set start, Waypoint (set
  destination in game) and Avoid (pressed and red-tinted as Avoided). Each tile
  has an icon above a visible label. A fact strip follows (Jumps from you, the
  active Color by figure, then ship kills, jumps or sov), then Gate kills and
  what is in the system, then link rows: Jump Drive Range from here (a
  checkbox) and zKillboard and DOTLAN (trailing external mark). No ⋮.
- **Panel actions follow §6c restraint: no Show info.** The panel is the
  system's info, so a Show info row would open what is already open.
- **A selected system's gate links draw bold, every neighbour is named with its
  Color by figure, and the rest of the map steps back.** Clicking empty space
  clears the selection.
- **The count layers share one stepped scale, not a fade.** Jumps, NPC kills and
  ship and pod kills run gray (0), blue, yellow, orange, red (the extreme), using
  `text-faint`, `accent`, `warning`, Kill heat's orange and `danger`, with
  OKLCH blends between neighbours for in-between steps. The blue-to-yellow
  middle is lifted and desaturated toward a warm white so it never reads as a
  muddy green. Edges follow the data's real spread: Jumps 0, 1–9, 10–49,
  50–99, 100–149, 150–299, 300–499, 500–999, 1000+ (Jita runs about 3,000 an
  hour, most systems under 100); NPC kills 0, 1–9, 10–49, 50–99, 100–199,
  200–299, 300–499, 500–799, 800+; ship and pod kills 0, 1–2, 3–5, 6–9, 10+,
  with a red ring for any pod kill. A continuous ramp against a fixed maximum
  put every system but the hubs in its faint first third. The legend title
  names the layer and shows one swatch per step with its range; the figure
  beside each name carries the order for colour-blind readers. Route Safety's
  Kill heat tint is unchanged; on the map 1–2 kills is the scale's blue, not
  Kill heat's pale yellow.
- **The other layers keep their own colours.** Sov holder: the ten largest
  holders each get a hue, every other alliance one grey "Other alliance" (the
  panel names it), and no sov an empty ring. Faction warfare: one hue per
  faction, contested as a ring filled in quarters, never a fade. Incursions: one
  colour per state, Staging and Infested (decision 20261201-180908), the rest
  faint grey.
- **The map canvas is drawn like a map, not a chart.** Gate links in three
  strengths: inside a constellation faintest, between constellations stronger,
  between regions their own muted blue, with long cross-region links drawn at
  the back at low alpha. Each region gets a soft flat shape (a padded union of
  its systems) and, zoomed out, its name as a faint watermark; under Sov holder
  the shape takes the region's main holder's hue, making an influence map.
  Labels carry a dark halo. The route draws road-style (a dark casing under the
  accent line, direction chevrons, numbered stop discs), which also keeps it
  apart from the blue count step. No ring marks trade hubs or station systems
  (dropped 2026-12-02 at the player's request, with the dots doubled close in). The camera flies to a searched, found or clicked
  system over 350 ms (eased), and snaps under reduced motion.
- **The Star Map canvas has a design exception to "No gradients, anywhere".**
  Heat clouds at far zoom for the count layers, a glow on their top two buckets,
  and the label halo. It covers that one canvas (DESIGN.md §1 "Star Map
  canvas"); the panel, legend and toolbar stay flat. A map of 5,000 systems
  reads as noise without density shading at universe zoom.
- **The layout is its own lazy file; regions.json stays as it is.** `market/starMap.json`
  holds only `position2D` (scaled into a 10,000-unit square, y down), each system's
  constellation, constellation names and every region name. Names, security, regions
  and gates still come from `systems.json` and `jumps.json`. `regions.json` lists only
  market regions and market code reads it, so it is not widened.
- **Station services are a separate file, one bit mask per NPC station.**
  `market/stationServices.json` lists station, system and a mask whose bit order the
  file names (clone bay is the SDE's Cloning, not Jump Clone Facility). Find nearest
  needs the system, not the 836 KB `stations.json`.
- **Glow is a pre-rendered sprite, not `shadowBlur`.** Same look, and it keeps a frame
  inside the budget at full density. Glow is skipped while heat clouds show.
- **Phase 2 adds layers, overlays and panel sections as files** (`layers/*Layer.ts`,
  `overlays/*Overlay.tsx`, `panel/*Section.tsx`), found by glob; no list to edit. See
  `src/features/travel/starMap/README.md`.
