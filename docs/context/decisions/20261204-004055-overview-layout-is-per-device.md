# Scope decisions — Overview layout is per device (issue #7035)

_Recorded 2026-12-04 · issue #7035._

- **The Overview layout is stored on the device, never synced.** Key `overviewLayout` in Dexie.
  A change on one device never reaches another; backup and restore (Settings > App & backup) is
  the deliberate way to move one. Rules out a per-form-factor synced layout and a "copy layout
  from another device" control.
- **The old `sync.overviewLayout` value stays untouched on the server and in Dexie.** It is read
  once as the seed for a device with no local layout, then ignored. It leaves the synced-settings
  allow-list so nothing writes it again. Dev and production share one Firebase project, so an old
  build on another device keeps loading its Overview from it.
- **A phone seeds without the widgets that had "Show on phone" off; every other device seeds the
  full layout.** "Show on phone" is retired: each device owns its set of widgets, so the flag is
  dropped when a layout is parsed and the Corp Board no longer hides widgets on a phone either.
- **A tablet or narrow desktop window counts as the device it is.** The layout belongs to the
  device, not the width; resizing a window never switches layouts. The seed asks "is this a
  phone" once, at first run on that device.
- **The Corp Board layout (`sync.corpOverviewLayout`) stays synced.** The ticket covers the
  Overview only.
- **Phone Customize draws the real widgets** with the shared grip, size picker and widget menu.
  No Move up / Move down buttons on a phone; the grip drags by touch and by keyboard.
