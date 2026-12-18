import type { AnsiblexGateRecord } from '@/db';
import type { TheraConnection } from '@/engine/route/theraConnections';
import { useRouteBridgesEnabled } from '@/features/route/routeBridgeSettings';
import {
  useRouteHoleHubs,
  useRouteHoleMinLife,
  useRouteHoleShipSize,
  useRouteHolesEnabled,
} from '@/features/route/routeHoleSettings';
import { ROUTE_RULE_STORES } from '@/features/route/routeRules';

const FAR_FUTURE = 4_102_444_800_000;

export const BASIS_HOLE_EXIT = 30000007;

export function gateRecord(fromId: number, toId: number): AnsiblexGateRecord {
  return {
    id: `paste:${fromId}:${toId}`,
    fromId,
    toId,
    name: 'gate',
    source: 'paste',
    foundBy: [],
    savedAt: 0,
  };
}

export function theraHole(id: string): TheraConnection {
  return {
    id,
    hub: 'thera',
    hubSignature: null,
    exitSignature: null,
    exitSystemId: BASIS_HOLE_EXIT,
    exitSystemName: null,
    exitClass: null,
    exitRegionName: null,
    wormholeType: null,
    maxShipSize: 'large',
    expiresAt: FAR_FUTURE,
  };
}

export function resetBasisStores(): void {
  const stores = [
    ...ROUTE_RULE_STORES,
    useRouteBridgesEnabled,
    useRouteHolesEnabled,
    useRouteHoleShipSize,
    useRouteHoleMinLife,
    useRouteHoleHubs,
  ];
  for (const store of stores) {
    const setState = store.setState as (partial: { hydrated: boolean; value?: unknown }) => void;
    setState({ hydrated: false, value: store.getInitialState().value });
  }
}
