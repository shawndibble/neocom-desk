import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react';
import type { JumpsAwayResult } from '@/engine/clone/jumpsAway';
import type { RoutePreferenceKind } from '@/engine/route/jumpRoute';
import { routeHoles } from '@/engine/route/routeHoles';
import { gatesOf } from '@/features/route/ansiblexGates';
import { loadTheraConnections } from '@/lib/eveScout';
import { findLocalJumps, type RouteGraphExtras } from './localRoute';
import { useJumpBasisInputs } from './jumpBasisInputs';
import { useRouteBridgesEnabled } from './routeBridgeSettings';
import { loadRouteHoleQuery } from './routeHoleSettings';
import { loadRouteRules, type RouteRules } from './routeRules';
import { networkFromKeys, networkKeys } from './routeSafetyKeys';

export interface JumpBasis {
  rules: RouteRules;
  network: RouteGraphExtras;
  key: string;
  hydrated: boolean;
  podKillsUnavailable: boolean;
}

export function useJumpBasis(preferenceOverride?: RoutePreferenceKind | null): JumpBasis {
  const { routeQuery, holeQuery, holesState, holes, bridgeQuery, gateRecords, bridges } =
    useJumpBasisInputs({ preference: preferenceOverride });
  const { holesKey, bridgesKey } = networkKeys(holes, bridges);
  const network = useMemo(() => networkFromKeys({ holesKey, bridgesKey }), [holesKey, bridgesKey]);

  const holesSettled = !holeQuery.enabled || holesState.kind !== 'loading';
  const bridgesSettled = !bridgeQuery.enabled || gateRecords !== undefined;
  const hydrated =
    routeQuery.hydrated &&
    holeQuery.hydrated &&
    bridgeQuery.hydrated &&
    holesSettled &&
    bridgesSettled;

  const key = `${routeQuery.key}|${holesKey}|${bridgesKey}`;
  const { rules, podKillsUnavailable } = routeQuery;
  return useMemo(
    () => ({ rules, network, key, hydrated, podKillsUnavailable }),
    [rules, network, key, hydrated, podKillsUnavailable]
  );
}

const SharedJumpBasis = createContext<JumpBasis | null>(null);

export function JumpBasisProvider({ children }: { children: ReactNode }) {
  const basis = useJumpBasis();
  return createElement(SharedJumpBasis.Provider, { value: basis }, children);
}

export function useSharedJumpBasis(): JumpBasis {
  const shared = useContext(SharedJumpBasis);
  // eslint-disable-next-line react-hooks/rules-of-hooks -- provider presence is fixed for a mount
  return shared ?? useJumpBasis();
}

export async function loadJumpBasis(): Promise<Pick<JumpBasis, 'rules' | 'network'>> {
  const [rules, holeQuery] = await Promise.all([
    loadRouteRules(),
    loadRouteHoleQuery(),
    useRouteBridgesEnabled.getState().hydrate(),
  ]);
  const now = Date.now();
  const holesResult = holeQuery.enabled ? await loadTheraConnections(now) : null;
  const holes =
    holesResult?.kind === 'ok' ? routeHoles(holesResult.connections, holeQuery.settings, now) : [];
  const bridges = useRouteBridgesEnabled.getState().value
    ? await gatesOf().catch(() => null)
    : null;
  return { rules, network: networkFromKeys(networkKeys(holes, bridges)) };
}

export async function jumpsBetween(
  originSystemId: number,
  destinationSystemId: number,
  basis: Pick<JumpBasis, 'rules' | 'network'>
): Promise<JumpsAwayResult> {
  if (originSystemId === destinationSystemId) return { kind: 'known', jumps: 0 };
  const result = await findLocalJumps(
    originSystemId,
    destinationSystemId,
    basis.rules,
    basis.network
  );
  return result.kind === 'known'
    ? { kind: 'known', jumps: result.jumps }
    : { kind: 'unknown', reason: 'noRoute' };
}
