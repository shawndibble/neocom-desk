import { useMemo } from 'react';
import type { RoutePreferenceKind } from '@/engine/route/jumpRoute';
import type { TheraConnection } from '@/engine/route/theraConnections';
import { useAnsiblexGates } from './ansiblexGates';
import { useRouteBridgeQuery } from './routeBridgeSettings';
import { NO_HOLE_OVERRIDES, useRouteHoleQuery, type RouteHoleOverrides } from './routeHoleSettings';
import { useRouteQuery, type RouteQuery } from './routeRules';
import { useRouteHoles } from './useRouteHoles';

interface JumpBasisOptions {
  preference?: RoutePreferenceKind | null;
  holeOverrides?: RouteHoleOverrides;
  bridgeOverride?: boolean | null;
  barredFromHighsec?: boolean;
}

const NO_HOLES: readonly TheraConnection[] = [];

export function useJumpBasisInputs({
  preference,
  holeOverrides = NO_HOLE_OVERRIDES,
  bridgeOverride = null,
  barredFromHighsec = false,
}: JumpBasisOptions) {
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
