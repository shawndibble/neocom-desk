# Scope decisions — Standings read corporation and alliance contacts

_Recorded 2026-11-28._

- **Every standing tag shows the standing EVE's Local shows**: Pilot Lookup,
  Local list, Contacts, Mail and Contracts. Every
  entry on the active Character's own, corporation's and alliance's contact
  lists that names the pilot, their corporation or their alliance counts. A
  pilot your corporation set blue but you never rated was neutral here and blue
  in game; that mismatch was the reason for this change.
- **Rule: the highest blue entry wins, else the worst red, else a neutral one.**
  It follows EVE's default overview colortag order, which checks the excellent
  and good standing states before the bad and terrible ones (CCP dev blog
  "Standings and EVE Gate: The way forward": "in the default setup with the
  blues first, it's essentially highest standing counts"). Ties keep your own
  list first, then the most specific entry. A player who reorders colortags in
  game can see a different tag; we do not read overview settings.
- **This changes personal-only results too.** A personal -5 on a pilot plus a
  personal +10 on their alliance used to show orange (most specific won); it
  now shows blue, as in game.
- **`esi-corporations.read_contacts.v1` and `esi-alliances.read_contacts.v1`
  join the base grant, in `characterDetails`.** No opt-in group, per the
  standing preference against extra SSO trips per Character. Neither endpoint
  needs a Corp Role.
- **A missing scope degrades silently.** A login from before this change is not
  called and shows personal standings only, as before; no banner. Logging the
  Character in again picks the scopes up.
- **One home for the logic: `src/features/character/contactStandings.ts`.**
  `loadViewerStandings` loads the three lists and the Character's own corp
  and alliance; `effectiveStanding` / `characterStanding` resolve; every
  page calls them. The old personal-only resolver (`entityStanding.ts`) and
  Travel's own copy (`engine/pilotList/standing.ts`) are gone.
- **The index is keyed by list, entity type and id**, so a corporation and a
  pilot that share an id never collide. Faction entries still count, for
  militia pilots.
- **Members of NPC corporations skip the corporation list**: ESI has none to
  give.
