# Scope decisions — In-app video guide: quick tips, and a menu on pages with several videos

_Recorded 2026-11-30._

- **Six short single-feature clips (under 1:20) are "Quick tips", kept in `TIP_VIDEOS` beside the long walkthroughs in `TOUR_VIDEOS`** (`features/videos/videoCatalog.ts`). Help › Videos lists them as their own last group. The Login page's "Watch it work" stays the promo and the long walkthroughs (`LOGIN_VIDEOS`): a tip shows one feature, not a job start to finish. A tip's player title is its library name; it has no `login.tourVideos` entry because it never appears on the Login page. Extends decision `20261129-204745`.
- **A page may have several videos; with two or more, the page's play button opens a small menu of them** (Shawn). Ships › Fittings carries the "Fit a ship and undock" chapter and "Improve a fit on your budget". Pages with one video keep the direct play button. A tip always starts at 0.
- **Tips added to pages:** Fitting Compare (`/ships/fittings/compare`, compare only: its own clip says more than the undock chapter), the Market browser (`/market`, `/market/browser`: the nearest seller in every region), Appraisal (`/market/appraisal`: paste anything, since a pasted pile lands there), Contacts › NPC Standings and Clones. Still desktop only, icon only, never on a phone.
