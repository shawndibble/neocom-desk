import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { waypointParts, waypointSequence, type WaypointLeg } from '@/engine/route/waypoints';
import type { EsiEndpointId } from '@/esi/registry';
import { loadCharacterSolarSystemId } from '@/features/character/location';
import { findLocalRoute } from '@/features/route/localRoute';
import { resolvePlaceSystemId } from '@/features/route/placeSystem';
import { loadRouteRules } from '@/features/route/routeRules';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import { setWaypointsInGame, type SetWaypointsResult } from './sendWaypoints';

export const LOCATION_ENDPOINTS: readonly EsiEndpointId[] = ['getCharacterLocation'];

export type EveryStepPlan =
  { kind: 'route'; waypoints: number[] } | { kind: 'no-location' } | { kind: 'no-route' };

export async function planEveryStep(
  characterId: number,
  locationIds: readonly number[]
): Promise<EveryStepPlan> {
  let origin = await loadCharacterSolarSystemId(characterId, 0).catch(() => null);
  if (origin === null) return { kind: 'no-location' };
  const rules = await loadRouteRules();
  const legs: WaypointLeg[] = [];
  for (const locationId of locationIds) {
    const destination = await resolvePlaceSystemId(locationId, characterId).catch(() => null);
    if (destination === null) return { kind: 'no-route' };
    const route = await findLocalRoute(origin, destination, rules);
    if (route.kind !== 'route') return { kind: 'no-route' };
    legs.push({
      to: locationId,
      rows: route.systems.map((systemId, index) => ({
        systemId,
        entry: index === 0 ? null : { kind: 'gate' },
      })),
    });
    origin = destination;
  }
  return { kind: 'route', waypoints: waypointSequence(legs, { everySystem: true }).waypoints };
}

export interface PendingParts {
  key: string;
  parts: number[][];
  next: number;
}

export interface EveryStepSend {
  tone: 'status' | 'alert';
  text: ReactNode;
  pending: PendingParts | null;
}

export async function sendEveryStep(
  characterId: number,
  locationIds: readonly number[],
  pending: PendingParts | null,
  t: TFunction,
  failureText: (result: SetWaypointsResult & { ok: false }, total: number) => ReactNode
): Promise<EveryStepSend> {
  const key = `${characterId}:${locationIds.join(',')}`;
  let current = pending?.key === key ? pending : null;
  if (current === null) {
    const plan = await planEveryStep(characterId, locationIds);
    if (plan.kind !== 'route') {
      const text = t(
        plan.kind === 'no-location' ? 'travel.waypoints.noLocation' : 'travel.waypoints.noRoute'
      );
      return { tone: 'alert', text, pending: null };
    }
    if (plan.waypoints.length === 0) {
      return { tone: 'status', text: t('travel.waypoints.nothingToSet'), pending: null };
    }
    current = { key, parts: waypointParts(plan.waypoints), next: 0 };
  }
  const part = current.parts[current.next];
  const result = await setWaypointsInGame(characterId, part);
  if (!result.ok) {
    return { tone: 'alert', text: failureText(result, part.length), pending: current };
  }
  if (current.next === current.parts.length - 1) {
    return { tone: 'status', text: t('travel.waypoints.everyDone'), pending: null };
  }
  const last = part[part.length - 1];
  const systems = await loadSolarSystemsById().catch(() => null);
  return {
    tone: 'status',
    text: t('travel.waypoints.everyPartSet', {
      system: systems?.get(last)?.name ?? t('travel.stops.unnamed', { id: last }),
    }),
    pending: { ...current, next: current.next + 1 },
  };
}
