# Scope decisions — User-chosen colors for nav pages and system notes

_Recorded 2026-12-08._

- **A pilot picks a nav page's color and a system note's color from the same eight fixed swatches.** The swatches are eight of the Clock kinds hues (`src/components/ui/swatches.ts`), so each is already checked against the status colors and no parallel palette is minted. A free color picker is ruled out: it cannot promise contrast on every surface or distance from `danger`/`warning`.
- **Nav colors are per page, not per view, and tint only the icon.** The current page keeps its accent. Stored as `sync.navColors` (path to swatch name), edited in the rail's and the More sheet's Customize mode.
- **A system note's color lives on the note** (`SystemNote.color`, optional, so existing notes and older clients are unaffected), set in the note editor. It tints the glyph in Route Safety, the Star Map and the system panel; with no color the map glyph stays grey and Route Safety's stays accent. The two features keep separate settings and share only the palette and the `SwatchPicker`.
- **Color is never the identity on its own.** The page name and the note text are always written beside the tint.
