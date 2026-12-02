# Scope decisions — Star Map incursion roles are inferred from the gate graph

_Recorded 2026-12-01._

- **Incursion roles come from the gate graph.** ESI `/incursions` names only the staging system, not Vanguard, Assault or Headquarters. The map takes Staging from ESI, Headquarters as the infested system farthest from it by gates, Vanguard as those nearer than halfway, the rest Assault (`incursionRoles`, `src/engine/starMap/layerScales.ts`). Replace it if CCP exposes the real roles.
- **Contested is victory points over threshold,** drawn as a ring in quarters (any share above 0 fills at least one) and printed as a rounded %.
