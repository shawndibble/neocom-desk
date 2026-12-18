import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { db } from '@/db';
import type { TheraConnectionsResult } from '@/lib/eveScout';
import { BASIS_HOLE_EXIT, gateRecord, resetBasisStores, theraHole } from '@/test/routeBasis';
import type { RouteHolesState } from './useRouteHoles';
import { NO_HOLE_OVERRIDES, ROUTE_HOLES_KEY, useRouteHoleQuery } from './routeHoleSettings';
import { useRouteQuery } from './routeRules';
import { ROUTE_BRIDGES_KEY, useRouteBridgeQuery } from './routeBridgeSettings';

const holes = vi.hoisted(() => ({ state: { kind: 'off' } as RouteHolesState }));
const gates = vi.hoisted(() => ({ records: undefined as unknown }));
const thera = vi.hoisted(() => ({ load: vi.fn() }));

vi.mock('./useRouteHoles', () => ({ useRouteHoles: () => holes.state }));
vi.mock('./ansiblexGates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ansiblexGates')>()),
  useAnsiblexGates: () => gates.records,
}));
vi.mock('@/lib/eveScout', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/eveScout')>()),
  loadTheraConnections: () => thera.load(),
}));

import { loadJumpBasis, useJumpBasis } from './jumpBasis';

const HUB = 30000001;
const BRIDGED = 30000009;

function ready(list = [theraHole('a')]): RouteHolesState {
  return { kind: 'ready', holes: list, listed: list, fetchedAt: new Date(0), now: 0 };
}

async function bridgesOn(on: boolean) {
  await db.settings.put({ key: ROUTE_BRIDGES_KEY, value: on });
}

async function holesOn() {
  await db.settings.put({ key: ROUTE_HOLES_KEY, value: true });
}

beforeEach(async () => {
  await db.settings.clear();
  await db.ansiblexGates.clear();
  resetBasisStores();
  holes.state = { kind: 'off' };
  gates.records = [];
  thera.load.mockReset();
});

async function settled(preference?: 'shortest') {
  const hook = renderHook(() => useJumpBasis(preference));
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

  it('routes by a page preference over the saved default', async () => {
    const { result } = await settled('shortest');
    expect(result.current.rules.preference).toBe('shortest');
    expect(result.current.key).toBe('shortest:50:||');
  });

  it('adds the saved Ansiblex gates as one-jump connections once bridges are on', async () => {
    await bridgesOn(true);
    gates.records = [gateRecord(HUB, BRIDGED)];
    const { result } = await settled();
    expect(result.current.network.extraConnections).toContainEqual([HUB, BRIDGED]);
    expect(result.current.key).toBe(`prefer-highsec:50:||${HUB}:${BRIDGED}`);
  });

  it('ignores saved gates while bridges are off', async () => {
    gates.records = [gateRecord(HUB, BRIDGED)];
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

  it('adds the wormhole ends to the key and the network', async () => {
    holes.state = ready();
    const { result } = await settled();
    expect(result.current.key).toBe(`prefer-highsec:50:|${BASIS_HOLE_EXIT}:thera|`);
    expect(result.current.network.extraConnections?.length).toBeGreaterThan(0);
  });

  it('waits for the wormhole list while wormholes are on', async () => {
    await holesOn();
    holes.state = { kind: 'loading' };
    const waiting = renderHook(() => ({
      basis: useJumpBasis(),
      route: useRouteQuery(),
      holeQuery: useRouteHoleQuery(NO_HOLE_OVERRIDES),
      bridge: useRouteBridgeQuery(null),
    }));
    await waitFor(() => expect(waiting.result.current.holeQuery.enabled).toBe(true));
    await waitFor(() => expect(waiting.result.current.holeQuery.hydrated).toBe(true));
    await waitFor(() => expect(waiting.result.current.route.hydrated).toBe(true));
    await waitFor(() => expect(waiting.result.current.bridge.hydrated).toBe(true));
    expect(waiting.result.current.basis.hydrated).toBe(false);

    holes.state = ready();
    waiting.rerender();
    expect(waiting.result.current.basis.hydrated).toBe(true);
  });

  it('keeps the same network while the wormhole list is re-fetched with the same ends', async () => {
    holes.state = ready();
    const { result, rerender } = await settled();
    const before = result.current.network;
    const key = result.current.key;
    holes.state = ready([theraHole('b')]);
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
    await db.ansiblexGates.put(gateRecord(HUB, BRIDGED));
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
    await db.ansiblexGates.put(gateRecord(HUB, BRIDGED));
    expect((await loadJumpBasis()).network.extraConnections).toEqual([]);
  });

  it('adds the open wormholes once the wormhole list is on and readable', async () => {
    await holesOn();
    const ok: TheraConnectionsResult = {
      kind: 'ok',
      connections: [theraHole('a')],
      fetchedAt: new Date(0),
    };
    thera.load.mockResolvedValue(ok);
    const basis = await loadJumpBasis();
    expect(basis.network.extraConnections?.length).toBeGreaterThan(0);
  });

  it('counts no wormholes when the list cannot be read', async () => {
    await holesOn();
    thera.load.mockResolvedValue({ kind: 'unavailable' });
    expect((await loadJumpBasis()).network.extraConnections).toEqual([]);
  });

  it('never reads the wormhole list while wormholes are off', async () => {
    await loadJumpBasis();
    expect(thera.load).not.toHaveBeenCalled();
  });
});
