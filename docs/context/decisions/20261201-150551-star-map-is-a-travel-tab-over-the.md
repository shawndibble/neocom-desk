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
  a search jumps to a region or system.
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
  game, show Jump Drive Range from here, Show info, and outside links to
  zKillboard and DOTLAN. Where each action sits is the UI pass's call (DESIGN.md
  §6c).
- **Gate kills are looked up only for route systems and the selected system.**
  Placing a kill at a gate needs one ESI killmail call per kill; checking every
  visible system would make hundreds of calls on each pan.
- **Security keeps EVE's own colours, with the figure shown when zoomed in.**
  The figure is what makes it readable without colour. The busy layers (kills,
  jumps) use one hue from light to dark.
- **The map refreshes itself when a layer's data goes stale, and shows each
  layer's age.** It opens fitted to the trip, or centred on the active Character
  when there is none. The link carries Color by and the selected system.
