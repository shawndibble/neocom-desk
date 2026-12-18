import { useMemo } from 'react';
import type { AnsiblexGate } from '@/engine/route/ansiblex';
import type { RoutePreferenceKind } from '@/engine/route/jumpRoute';
import { routeSafetyNetwork } from '@/engine/route/routeSafetyTrip';
import type { HoleEnds } from '@/engine/route/routeHoles';
import type { TheraConnection } from '@/engine/route/theraConnections';
import { useAnsiblexGates } from './ansiblexGates';
import type { RouteGraphExtras } from './localRoute';
import { useRouteBridgeQuery } from './routeBridgeSettings';
import { NO_HOLE_OVERRIDES, useRouteHoleQuery, type RouteHoleOverrides } from './routeHoleSettings';
import { useRouteQuery, type RouteQuery } from './routeRules';
import { bridgeEndsFromKey, bridgeKey, holeEndsFromKey, holeNetworkKey } from './routeSafetyKeys';
import { useRouteHoles } from './useRouteHoles';

export interface JumpBasisOptions {
  preference?: RoutePreferenceKind | null;
  holes?: RouteHoleOverrides;
  bridges?: boolean | null;
  barredFromHighsec?: boolean;
}

const NO_OPTIONS: JumpBasisOptions = {};
const NO_HOLES: readonly TheraConnection[] = [];

export function useJumpBasisParts({
  preference = null,
  holes: holeOverrides = NO_HOLE_OVERRIDES,
  bridges: bridgeOverride = null,
  barredFromHighsec = false,
}: JumpBasisOptions = NO_OPTIONS) {
  const baseQuery = useRouteQuery(preference);
  const routeQuery = useMemo(
    (): RouteQuery =>
      barredFromHighsec
        ? {
            ...baseQuery,
            rules: { ...baseQuery.rules, barredFromHighsec: true },
            key: `${baseQuery.key}:nohs`,
          }
        : baseQuery,
    [baseQuery, barredFromHighsec]
  );
  const holeQuery = useRouteHoleQuery(holeOverrides);
  const holesState = useRouteHoles(holeQuery);
  const holes = holesState.kind === 'ready' ? holesState.holes : NO_HOLES;
  const listed = holesState.kind === 'ready' ? holesState.listed : null;
  const bridgeQuery = useRouteBridgeQuery(bridgeOverride);
  const gateRecords = useAnsiblexGates();
  const bridges =
    bridgeQuery.enabled && bridgeQuery.hydrated && gateRecords !== undefined ? gateRecords : null;
  return { routeQuery, holeQuery, holesState, holes, listed, bridgeQuery, gateRecords, bridges };
}

export function networkKeys(
  holes: readonly HoleEnds[],
  bridges: readonly AnsiblexGate[] | null
): { holesKey: string; bridgesKey: string } {
  return {
    holesKey: holeNetworkKey(holes),
    bridgesKey: bridges === null ? '' : bridgeKey(bridges),
  };
}

export function networkFromKeys({
  holesKey,
  bridgesKey,
}: ReturnType<typeof networkKeys>): RouteGraphExtras {
  return routeSafetyNetwork(holeEndsFromKey(holesKey), bridgeEndsFromKey(bridgesKey));
}
