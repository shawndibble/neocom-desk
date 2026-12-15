# Scope decisions — The ring ship takes a background: nebula, transparent or a race's sky, chosen per ship

_Recorded 2026-12-15._

- **Every ship shows its race's sky by default.** The four empires' ships take their own empire's sky; the pirate factions take the empire they come from (Guristas Caldari, Angel Cartel Minmatar, Blood Raiders and Sansha's Nation Amarr, Serpentis Gallente), decided with Shawn on 2026-12-15. Every other faction (ORE, Triglavian, EDENCOM, CONCORD, Mordu's Legion and the rest) keeps the nebula. CCP has no per-faction or pirate skies, only per-region ones, so a race gets one chosen by eye.
- **A pick is kept per ship, like a SKIN, and is always stored.** The key is `shipBackground.<typeId>`; a pick equal to the ship's default is stored too, so it survives a later change to the faction table.
- **The picker is in the expanded view only, as the "Appearance" panel's Background section above SKIN.** The pick and the faction default apply to the Ring's circle as well.
- **The skies are served from the app (`public/hologram/sky-<race>-0..5.webp`) like the nebula,** built by the hologram package's pipeline from CCP's universe skies; Jove is offered but is no ship's default.
- **Background and SKIN each fold, and the fold is remembered for every ship,** under `shipAppearance.folded.background` and `shipAppearance.folded.skin`, so a user who rarely changes the background can keep it folded and reach the long SKIN list at once.
- **The ship is not drawn until its background is known.** The ring waits for the ship tree's answer (or a saved pick) before it starts the viewer, and the viewer has the starting sky in place before it resolves, so a ship never shows the nebula first on its way to its race's sky. A change from the panel is a short cross-fade in the viewer, not the ship's dissolve.
