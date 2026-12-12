# Scope decisions — The ring ship tilts under two fingers on touch

_Recorded 2026-12-12._

- **On touch, two fingers moved up or down together tilt the Fitting Ring's ship; one finger still only turns it.** A phone could turn the hull sideways but never tilt it, because a vertical one-finger swipe is left to scroll the page (the ring sits in a scrolling page, `touch-action: pan-y`). Two fingers already belong to the hull (pinch zooms, and the page's own pinch is blocked), so the tilt rides on that gesture: the pinch's change in spread zooms and the move of the fingers' midpoint tilts, both in the same move, as a map's two-finger tilt does. Rules out a one-finger tilt on touch, which would take the page's vertical scroll whenever a finger lands on the ship, and a separate tilt control.
