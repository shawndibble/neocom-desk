import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { db } from '@/db';
import type { TheraConnection } from '@/engine/route/theraConnections';
import type { RouteHolesState } from './useRouteHoles';
import { ROUTE_RULE_STORES, useRouteQuery } from './routeRules';
import {
  ROUTE_BRIDGES_KEY,
  useRouteBridgeQuery,
  useRouteBridgesEnabled,
} from './routeBridgeSettings';

const holes = vi.hoisted(() => ({ state: { kind: 'off' } as RouteHolesState }));
const gates = vi.hoisted(() => ({ records: undefined as unknown }));

vi.mock('./useRouteHoles', () => ({ useRouteHoles: () => holes.state }));
vi.mock('./ansiblexGates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ansiblexGates')>()),
  useAnsiblexGates: () => gates.records,
}));

import { loadJumpBasis, useJumpBasis } from './jumpBasis';

const HUB = 30000001;
const BRIDGED = 30000009;
const EXIT = 30000007;

function gate(fromId: number, toId: number) {
  return {
    id: `paste:${fromId}:${toId}`,
    fromId,
    toId,
    name: 'gate',
    source: 'paste' as const,
    foundBy: [],
    savedAt: 0,
  };
}

function hole(id: string): TheraConnection {
  return {
    id,
    hub: 'thera',
    hubSignature: null,
    exitSignature: null,
    exitSystemId: EXIT,
    exitSystemName: null,
    exitClass: null,
    exitRegionName: null,
    wormholeType: null,
    maxShipSize: null,
    expiresAt: 0,
  };
}

function ready(list: TheraConnection[]): RouteHolesState {
  return { kind: 'ready', holes: list, listed: list, fetchedAt: new Date(0), now: 0 };
}

async function bridgesOn(on: boolean) {
  await db.settings.put({ key: ROUTE_BRIDGES_KEY, value: on });
}

beforeEach(async () => {
  await db.settings.clear();
  await db.ansiblexGates.clear();
  for (const store of [...ROUTE_RULE_STORES, useRouteBridgesEnabled]) {
    const setState = store.setState as (partial: { hydrated: boolean; value?: unknown }) => void;
    setState({ hydrated: false, value: store.getInitialState().value });
  }
  holes.state = { kind: 'off' };
  gates.records = [];
});

async function settled() {
  const hook = renderHook(() => useJumpBasis());
  await waitFor(() => expect(hook.result.current.hydrated).toBe(true));
  return hook;
}

describe('useJumpBasis', () => {
  it('keys the basis by route, holes and bridges, and leaves the Route Ship rule out', async () => {
    const { result } = await settled();
    expect(result.current.key).toBe('prefer-highsec:50:||');
    expect(result.current.rules).not.toHaveProperty('barredFromHighsec');
    expect(result.current.network.extraConnections).toEqual([]);
  });

  it('adds the saved Ansiblex gates as one-jump connections once bridges are on', async () => {
    await bridgesOn(true);
    gates.records = [gate(HUB, BRIDGED)];
    const { result } = await settled();
    expect(result.current.network.extraConnections).toContainEqual([HUB, BRIDGED]);
    expect(result.current.key).toBe(`prefer-highsec:50:||${HUB}:${BRIDGED}`);
  });

  it('ignores saved gates while bridges are off', async () => {
    gates.records = [gate(HUB, BRIDGED)];
    const { result } = await settled();
    expect(result.current.network.extraConnections).toEqual([]);
    expect(result.current.key).toBe('prefer-highsec:50:||');
  });

  it('waits for the saved gates before it is hydrated, but only when bridges are on', async () => {
    await bridgesOn(true);
    gates.records = undefined;
    const waiting = renderHook(() => ({
      basis: useJumpBasis(),
      route: useRouteQuery(),
      bridge: useRouteBridgeQuery(null),
    }));
    await waitFor(() => expect(waiting.result.current.route.hydrated).toBe(true));
    await waitFor(() => expect(waiting.result.current.bridge.hydrated).toBe(true));
    expect(waiting.result.current.basis.hydrated).toBe(false);
    expect(waiting.result.current.basis.network.extraConnections).toEqual([]);

    gates.records = [];
    waiting.rerender();
    expect(waiting.result.current.basis.hydrated).toBe(true);
  });

  it('does not wait for saved gates while bridges are off', async () => {
    gates.records = undefined;
    const { result } = await settled();
    expect(result.current.hydrated).toBe(true);
  });

  it('waits for the wormhole list while holes are on, and adds their ends', async () => {
    holes.state = ready([hole('a')]);
    const { result } = await settled();
    expect(result.current.key).toBe(`prefer-highsec:50:|${EXIT}:thera|`);
    expect(result.current.network.extraConnections?.length).toBeGreaterThan(0);
  });

  it('keeps the same network while the wormhole list is re-fetched with the same ends', async () => {
    holes.state = ready([hole('a')]);
    const { result, rerender } = await settled();
    const before = result.current.network;
    const key = result.current.key;
    holes.state = ready([hole('b')]);
    rerender();
    expect(result.current.network).toBe(before);
    expect(result.current.key).toBe(key);
  });
});

describe('loadJumpBasis', () => {
  it('reads the saved rules and no Route Ship rule', async () => {
    const basis = await loadJumpBasis();
    expect(basis.rules).toEqual({ preference: 'prefer-highsec', securityPenalty: 50, avoid: [] });
    expect(basis.rules).not.toHaveProperty('barredFromHighsec');
    expect(basis.network.extraConnections).toEqual([]);
  });

  it('adds the saved Ansiblex gates once bridges are on', async () => {
    await bridgesOn(true);
    await db.ansiblexGates.put(gate(HUB, BRIDGED));
    const basis = await loadJumpBasis();
    expect(basis.network.extraConnections).toContainEqual([HUB, BRIDGED]);
  });

  it('counts no bridges when the saved gates cannot be read', async () => {
    await bridgesOn(true);
    vi.spyOn(db.ansiblexGates, 'orderBy').mockImplementationOnce(() => {
      throw new Error('blocked');
    });
    const basis = await loadJumpBasis();
    expect(basis.network.extraConnections).toEqual([]);
  });

  it('ignores saved gates while bridges are off', async () => {
    await db.ansiblexGates.put(gate(HUB, BRIDGED));
    expect((await loadJumpBasis()).network.extraConnections).toEqual([]);
  });
});
