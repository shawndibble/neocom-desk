# Scope decisions — Place Info shows solar systems; the Star Map panel opens it

_Recorded 2026-12-02 · follows issue #6899 (owner request in session)._

- **Place Info has a solar system view.** It shows security, region, planets by type (the
  baked PI planet counts) and the system's NPC stations as Place links, with Set destination,
  View route and Open in EVE. No ESI call: baked data only. Moons, belts, neighbours, the
  star and the constellation are left out.
- **A station's Place Info adds its owner, services and agents** from baked data (stations,
  station services, NPC corporations, agents). Office rent, docking size and reprocessing
  figures (ESI only) are left out.
- **Place Info has Open in EVE** for a station, structure or system (title bar, as in Show
  Info). On a phone it keeps the fitted sheet every Place Info uses.
- **The Star Map panel's system name and station names open Place Info.** This supersedes
  "Panel actions follow §6c restraint: no Show info" in
  `20261201-150551-star-map-is-a-travel-tab-over-the.md`: the panel shows travel facts, the
  dialog shows what the system holds. It is a §6c "Destination follows the page" override
  for the system name only. Route Safety stays one step away (the dialog's View route), and
  `SystemLink` elsewhere still opens Route Safety.
