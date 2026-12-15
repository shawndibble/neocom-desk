# Scope decisions — The Ship Tree remembers its faction and map position per device

_Recorded 2026-12-13._

- **Faction and map position stay on this device, in `localStorage`, not synced.** A map
  position depends on the screen it was made on, and it is read before the first paint and
  written on every pan, so it does not go through the settings store.
- **A URL that names a faction or ship wins.** The remembered faction only fills a bare
  `/ships/tree`.
- **The Ship Info window and the List view's open sections are not restored.** A window that
  opens by itself gets in the way.
