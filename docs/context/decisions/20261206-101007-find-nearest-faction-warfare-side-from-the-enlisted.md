# Scope decisions — Find nearest faction warfare: side from the enlisted Character, quarter steps, no frontline mark (issue #7135)

_Recorded 2026-12-06 · issue #7135._

- **The side filter comes from the active Character's enlistment** (`/characters/{id}/fw/stats`, the Faction Warfare widget's read). Enemy is the other side of the warzone: Amarr against Minmatar, Caldari against Gallente. With no active Character, no `factionWarfare` Permission, no enlistment, or a pirate enlistment, the side control is hidden and every warzone system counts: the app does not guess a side. Default is "Held by the enemy", the "where do I push tonight" question.
- **Contested share is picked in quarters (any, 25, 50, 75 %)**, the same steps as the map's contested ring arcs, not a free number.
- **No frontline mark.** ESI's `/fw/systems/` does not name frontline systems; the ticket made working them out from enemy-held gate neighbours optional. Left out until asked for; the Star Map model's `neighbours` makes it a small follow-up.
- **Not held for the Feb 2027 "Conquests" rework.** Find nearest reads `/fw/systems/` live each time and stores no history, so a change in what the figures mean cannot mix two meanings. Revisit the filters after the rework.
