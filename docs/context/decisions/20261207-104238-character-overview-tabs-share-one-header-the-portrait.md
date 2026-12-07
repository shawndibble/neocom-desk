# Scope decisions — Character overview tabs share one header; the portrait and name open Show Info

_Recorded 2026-12-07. Issue #7210._

- **One header, every tab, every width.** Overview, Clones, Employment History and SRP draw `CharacterHeader` and nothing else (`CompactCharacterHeader` is gone). The identity row is the portrait, the name, the corporation and the alliance, as tall as the 64 px portrait; the button cluster (the tab's actions, then the alerts bell) sits at the end of that row on a phone too. Amends `20260902-101732` and `20261014-081757`.
- **The title and achievement points line is gone from the header.** `AchievementLine` stays for the Characters tables; `CharacterAchievementLine`, the header's one-character wrapper, had no other user and is deleted.
- **Corporation and alliance are plain, truncating lines, not links, at every width.** The portrait and the name are the one way in: both open the character's Show Info (`?info=character-<id>`), which already has Corporation and Alliance tabs.
- **The name is the exception to "a clickable entity name is accent".** It stays in text colour with an underline on hover and focus, a "Show info" tooltip where hover exists, and the portrait link is `aria-hidden` and out of the tab order (the name is the accessible link). A blue page title beside a plain portrait read as an error state.
- **On a phone the cluster is the tab's one ⋮ (when it has actions), then the bell.** Clones' Refresh sits in the ⋮; Employment History's Refresh and Export share one ⋮; SRP and the Overview's first-run chooser have no actions, so just the bell. From `md` up, Refresh (and Export) stay beside the bell. Three icons beside the name clipped it.
- **The Next deadline and the scope control move to one row under the tabs, Overview only.** Next truncates on the left, the scope control sits on the right, at every width. The "Next" word is hidden on a phone. The scope control no longer has its own row.
- **Clones' Total SP and Unallocated SP chips sit under the tab row**, not in the header, so the header is identical on every tab and `CharacterHeader` carries no SP.
