# Scope decisions — Login hero is a command bar: search, quick links, paste anywhere

_Recorded 2026-12-18._

- **The `/login` hero is a command bar, not a pitch.** "Search it. Or paste it." over a search box that works in place (Ctrl/Cmd+K focuses it), five quick links (Market search, Appraisal, Build Plans, Route, Pilot Lookup), and the paste-anywhere hint, with the EVE SSO button and trust line under it. This supersedes the 7554 demotion of the open-the-app path: looking around first is the default, and the sign-in prompts already live throughout the visitor pages, so the hero no longer sells.
- **Market search stays separate from Appraisal** in the quick links; they are different jobs.
- **No example pilot** and no "Look around first" link: the quick links are the look-around.
- **The page is the hero and a footer, nothing else.** Everything under the login button is gone (at a glance, areas, away, tour, trust, community, FAQ, closing call to action), and so are the header's jump links. The aim is to get a visitor using the app at once. The permissions disclosure still lives in the custom-permissions dialog.
- **The footer** is the existing divider and plain text links plus FAQ (the in-app `/help/faq`) and YouTube.
- **The hero search is in place, not a modal.** It is the command palette's body rendered inline (`InlineCommandSearch`), so typing shows results right there and Ctrl/Cmd+K focuses it. The same component is meant for the mobile More menu's search.
- **The reticle art and the hero tour link are gone.**
- **First-visit funnel events are a follow-up**, not part of this change.
- **The search finds pilots.** The box says pilots, so a typed name looks one up: an exact name for everyone, and partial names too once the active character holds the search permission (the same rule the Pilot Lookup page uses for its suggestions). A visitor typing half a name gets nothing for it; there is no public partial-name search.
