import { bridgeBetween } from '@/engine/route/ansiblex';
import {
  waypointSequence,
  type HopKind,
  type WaypointLeg,
  type WaypointSequence,
} from '@/engine/route/waypoints';
import { getCharacterLocation } from '@/esi/endpoints';
import type { EsiEndpointId } from '@/esi/registry';
import { gatesOf } from '@/features/route/ansiblexGates';
import { loadJumpBasis } from '@/features/route/jumpBasis';
import { findLocalRoute } from '@/features/route/localRoute';
import { resolvePlaceSystemId } from '@/features/route/placeSystem';
import { useRouteBridgesEnabled } from '@/features/route/routeBridgeSettings';
import { loadJumpGraph } from '@/sde/jumpGraph';

export const LOCATION_ENDPOINTS: readonly EsiEndpointId[] = ['getCharacterLocation'];

export type EveryStepPlan =
  ({ kind: 'route' } & WaypointSequence) | { kind: 'no-location' | 'no-route' | 'unknown' };

export async function planEveryStep(
  characterId: number,
  locationIds: readonly number[]
): Promise<EveryStepPlan> {
  let origin = await getCharacterLocation(characterId).then(
    (read) => read.data?.solar_system_id ?? null,
    () => null
  );
  if (origin === null) return { kind: 'no-location' };
  const [basis, graph] = await Promise.all([loadJumpBasis(), loadJumpGraph()]);
  if (!graph) return { kind: 'unknown' };
  const bridges = useRouteBridgesEnabled.getState().value ? await gatesOf().catch(() => []) : [];
  const kindOf = (from: number, to: number): HopKind =>
    graph.get(from)?.includes(to) ? 'gate' : bridgeBetween(bridges, from, to) ? 'bridge' : 'hole';
  const legs: WaypointLeg[] = [];
  for (const locationId of locationIds) {
    const destination = await resolvePlaceSystemId(locationId, characterId).catch(() => null);
    if (destination === null) return { kind: 'unknown' };
    const route = await findLocalRoute(origin, destination, basis.rules, basis.network);
    if (route.kind !== 'route') return { kind: route.kind };
    const { systems } = route;
    legs.push({
      to: locationId,
      rows: systems.map((systemId, index) => ({
        systemId,
        entry: index === 0 ? null : { kind: kindOf(systems[index - 1], systemId) },
      })),
    });
    origin = destination;
  }
  return { kind: 'route', ...waypointSequence(legs, { everySystem: true }) };
}
