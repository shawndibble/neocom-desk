# Star Map 2D / 3D toggle (#6899)

Stories: `mockups-starmap3d--*` (real `StarMap`, real SDE data, Security layer).

The 3D pictures are the real map fed true SDE positions, turned and tilted 45° with no
perspective (orthographic). Far systems step down in size and fade toward the
background, in 4 depth steps.

## Pictures

| Toggle (2D, today's map) | 3D at fit zoom |
|---|---|
| ![2d](mockups-starmap3d--toggle-2-d-1440.png) | ![3d](mockups-starmap3d--fit-3-d-1440.png) |

| Halfway through the switch | 3D, Jita selected |
|---|---|
| ![halfway](mockups-starmap3d--switch-halfway-1440.png) | ![selected](mockups-starmap3d--selected-3-d-1440.png) |

| Phone 390, 3D with touch hint |
|---|
| ![phone](mockups-starmap3d--phone-3-d-390.png) |

## Proposed

- **Toggle:** a `SegmentedControl` (size `sm`, "2D | 3D") left of the zoom stack, beside
  Fit. The link keeps it as `?view=3d`.
- **Turn vs move:** drag turns (yaw and tilt). Shift+drag moves on desktop; two fingers
  move on touch. Wheel and pinch zoom. Keyboard: arrows turn, Shift+arrows move, `+`/`−`
  zoom.
- **Hint (new component):** a one-time chip names the gestures the first time 3D opens.
  It goes on the first gesture.
- **Switch:** systems slide from the flat layout to their true places, then the view
  tilts. Reduced motion: instant, and no idle spin.

## Findings for the build

- **No new data.** `public/data/market/systemPositions.json` already has the true x/y/z
  (light years) for every drawn system: 234 KB, loaded by `loadSystemPositions`. Load it
  only when 3D is on.
- **New Eden is flat.** Height spans about 23 LY; width spans about 90-100 LY. At any
  tilt, 3D looks like a squashed 2D map with a little relief. This is the true shape.
- **Size cue is weak at fit zoom.** `dotRadius` has a 1.5 px floor, so far dots stop
  shrinking. The fade carries depth there. The build may need a lower floor in 3D.
- **Selection zooms in close**, so the depth cue only shows at fit and mid zoom.

Not chosen yet.
