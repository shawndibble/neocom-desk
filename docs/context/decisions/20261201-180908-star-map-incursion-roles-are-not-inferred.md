# Scope decisions — Star Map incursion roles are not inferred

_Recorded 2026-12-01._

- **The Incursions layer shows two states, Staging and Infested; it does not guess Vanguard, Assault or Headquarters.** ESI `/incursions` gives only `staging_solar_system_id` and `infested_solar_systems`. Any role split would be inferred, and a wrong Headquarters label would send pilots to the wrong system. Staging is the named system, Infested is every other system in the list (`incursionRoles`, `src/engine/starMap/layerScales.ts`). Revisit if CCP exposes the real roles.
- **Contested is victory points over threshold,** drawn as a ring in quarters (any share above 0 fills at least one) and printed as a rounded %.
