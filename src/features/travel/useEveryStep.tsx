import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantMissingLink } from '@/app/GrantMissingLink';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import type { Outcome } from '@/components/OutcomeNote';
import { waypointParts, type WaypointCutOff } from '@/engine/route/waypoints';
import { permissionsForEndpoints, type ScopeGroup } from '@/esi/registry';
import { resolvePlace } from '@/features/places';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import { useOnline } from '@/stores/network';
import { LOCATION_ENDPOINTS, planEveryStep } from './everyStep';
import { waypointFailureText } from './waypointFailureText';
import { WAYPOINT_ENDPOINTS, WAYPOINT_GROUPS } from './waypointOutcome';
import { sendNextPart, type PendingParts } from './waypointStepper';

const PLAN_FAILURES = {
  'no-location': 'travel.waypoints.noLocation',
  'no-route': 'travel.waypoints.noRoute',
  unknown: 'travel.waypoints.noRouteData',
} as const;

export function useEveryStep(characterId: number | null) {
  const { t } = useTranslation();
  const lacksWaypoint = useCharacterLacksEndpoints(characterId, WAYPOINT_ENDPOINTS);
  const lacksLocation = useCharacterLacksEndpoints(characterId, LOCATION_ENDPOINTS);
  const online = useOnline();
  const pending = useRef<PendingParts | null>(null);

  const reason =
    characterId === null
      ? t('travel.waypoints.needCharacter')
      : lacksWaypoint || lacksLocation
        ? t('permissions.grantMissing')
        : !online
          ? t('common.needsConnection')
          : null;
  const grantGroups: readonly ScopeGroup[] =
    characterId !== null && lacksLocation
      ? permissionsForEndpoints([...WAYPOINT_ENDPOINTS, ...LOCATION_ENDPOINTS])
      : [];

  async function cutOffText(cutOff: WaypointCutOff, group: 'nothing' | 'everyCutOff') {
    const systems = await loadSolarSystemsById().catch(() => null);
    const nameOf = (id: number) => systems?.get(id)?.name ?? t('travel.stops.unnamed', { id });
    return t(`travel.waypoints.${group}.${cutOff.kind}`, {
      entrance: nameOf(cutOff.entrance),
      exit: nameOf(cutOff.exit),
    });
  }

  async function send(locationIds: readonly number[]): Promise<Outcome> {
    if (characterId === null) return { tone: 'alert', text: reason };
    const key = `${characterId}:${locationIds.join(',')}`;
    let current = pending.current?.key === key ? pending.current : null;
    if (current === null) {
      const plan = await planEveryStep(characterId, locationIds);
      if (plan.kind !== 'route') return { tone: 'alert', text: t(PLAN_FAILURES[plan.kind]) };
      if (plan.waypoints.length === 0) {
        return {
          tone: 'status',
          text: plan.cutOff
            ? await cutOffText(plan.cutOff, 'nothing')
            : t('travel.waypoints.nothingToSet'),
        };
      }
      current = { key, parts: waypointParts(plan.waypoints), next: 0, cutOff: plan.cutOff };
    }
    const sent = await sendNextPart(characterId, current);
    pending.current = sent.pending;
    if (!sent.result.ok) {
      return {
        tone: 'alert',
        text: waypointFailureText(t, sent.result, sent.part.length) ?? (
          <GrantMissingLink groups={WAYPOINT_GROUPS} />
        ),
      };
    }
    if (sent.pending === null) {
      return {
        tone: 'status',
        text: current.cutOff
          ? await cutOffText(current.cutOff, 'everyCutOff')
          : t('travel.waypoints.everyDone'),
      };
    }
    const last = sent.part[sent.part.length - 1];
    const place = await resolvePlace({ locationId: last, characterId }).catch(() => null);
    return {
      tone: 'status',
      text: t('travel.waypoints.everyPartSet', {
        system: place?.name ?? t('travel.stops.unnamed', { id: last }),
      }),
    };
  }

  return {
    reason,
    grantGroups,
    send,
    clear: () => {
      pending.current = null;
    },
  };
}
