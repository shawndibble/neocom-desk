import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { db } from '@/db';
import type { TheraConnection } from '@/engine/route/theraConnections';
import type { RouteShipMass, RouteShipOption } from '@/features/route/routeShip';
import type { RouteHolesState } from '@/features/route/useRouteHoles';
import { ROUTE_RULE_STORES } from '@/features/route/routeRules';
import { ROUTE_BRIDGES_KEY, useRouteBridgesEnabled } from '@/features/route/routeBridgeSettings';
import { loadJumpBasis, useJumpBasis } from '@/features/route/jumpBasis';
import { useTripRoute, type TripParams } from './useTripRoute';

const safety = vi.hoisted(() => vi.fn((request: unknown) => request));
const shipMass = vi.hoisted(() => ({ current: null as unknown }));
const holes = vi.hoisted(() => ({ state: { kind: 'off' } as RouteHolesState }));
const gates = vi.hoisted(() => ({ records: undefined as unknown }));

vi.mock('./useRouteSafety', () => ({ useRouteSafety: (request: unknown) => safety(request) }));
vi.mock('@/features/route/routeJumpSettings', () => ({
  useRouteJump: () => ({ setup: null, ready: true, unavailable: false, skills: null }),
}));
vi.mock('@/features/route/useJumpStart', () => ({
  useJumpStart: () => ({ start: null, note: '' }),
}));
vi.mock('@/features/route/routeShip', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/route/routeShip')>()),
  useRouteShipMass: () => shipMass.current,
}));
vi.mock('@/features/route/useRouteHoles', () => ({ useRouteHoles: () => holes.state }));
vi.mock('@/features/route/ansiblexGates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/route/ansiblexGates')>()),
  useAnsiblexGates: () => gates.records,
}));

const FROM = 30000142;
const STOP = 30002187;
const EXIT = 30000007;
const SUPERCARRIER_GROUP = 659;
const JUMP_FREIGHTER_GROUP = 902;
const DRIVE = { fuelTypeId: 16274, fuelPerLy: 1, distanceFactor: 1, baseRangeLy: 6 };

const PARAMS = {
  from: null,
  stops: [],
  to: null,
  opt: false,
  ret: false,
  keep: false,
  pref: null,
  wh: null,
  whsize: null,
  whlife: null,
  whhub: null,
  jb: null,
  pin: [],
} as unknown as TripParams['params'];

function ship(groupId: number, hasDrive: boolean): RouteShipOption {
  return {
    typeId: 1,
    name: 'Hull',
    groupId,
    massKg: 1,
    drive: hasDrive ? (DRIVE as unknown as RouteShipOption['drive']) : null,
  };
}

function withShip(option: RouteShipOption | null) {
  shipMass.current = {
    ship: option,
    hulls: [],
    holeTable: {},
    ready: true,
    failed: false,
    retrying: false,
    retry: () => undefined,
  } satisfies RouteShipMass;
}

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

interface Request {
  route: { rules: Record<string, unknown>; key: string; hydrated: boolean };
  holes: readonly TheraConnection[];
  listed: readonly TheraConnection[] | null;
  bridges: readonly unknown[] | null;
}

function lastRequest(): Request {
  return safety.mock.calls.at(-1)?.[0] as Request;
}

beforeEach(async () => {
  await db.settings.clear();
  for (const store of [...ROUTE_RULE_STORES, useRouteBridgesEnabled]) {
    const setState = store.setState as (partial: { hydrated: boolean; value?: unknown }) => void;
    setState({ hydrated: false, value: store.getInitialState().value });
  }
  safety.mockClear();
  withShip(null);
  holes.state = { kind: 'off' };
  gates.records = [];
});

async function trip(params: Partial<TripParams['params']> = {}) {
  const hook = renderHook(() =>
    useTripRoute({ params: { ...PARAMS, ...params }, fromId: FROM, stops: [STOP] })
  );
  await waitFor(() => expect(lastRequest().route.hydrated).toBe(true));
  return hook;
}

describe('useTripRoute', () => {
  describe('the Route Ship rule', () => {
    it('closes high-sec for the trip route when the route ship is barred from it', async () => {
      withShip(ship(SUPERCARRIER_GROUP, true));
      const { result } = await trip();
      const { route } = lastRequest();
      expect(route.rules.barredFromHighsec).toBe(true);
      expect(route.key).toBe('prefer-highsec:50::nohs');
      expect(result.current.routeQuery.rules.barredFromHighsec).toBe(true);
      expect(result.current.routeQuery.key).toBe(route.key);
    });

    it.each([
      ['no route ship', null],
      ['a jump freighter, which may enter high-sec', ship(JUMP_FREIGHTER_GROUP, true)],
      ['a hull with no jump drive', ship(SUPERCARRIER_GROUP, false)],
    ])('leaves high-sec open for %s', async (_name, option) => {
      withShip(option);
      await trip();
      const { route } = lastRequest();
      expect(route.rules).not.toHaveProperty('barredFromHighsec');
      expect(route.key).toBe('prefer-highsec:50:');
    });

    it('reaches only the trip route: the jump basis counts every other number without it', async () => {
      withShip(ship(SUPERCARRIER_GROUP, true));
      await trip();
      expect(lastRequest().route.rules.barredFromHighsec).toBe(true);

      const basis = renderHook(() => useJumpBasis());
      await waitFor(() => expect(basis.result.current.hydrated).toBe(true));
      expect(basis.result.current.rules).not.toHaveProperty('barredFromHighsec');
      expect(basis.result.current.key).not.toContain('nohs');
      expect((await loadJumpBasis()).rules).not.toHaveProperty('barredFromHighsec');
    });
  });

  describe('the route preference', () => {
    it('routes by the link preference over the saved default', async () => {
      await trip({ pref: 'shortest' });
      expect(lastRequest().route.rules.preference).toBe('shortest');
    });
  });

  describe('bridges', () => {
    it('uses the saved gates when the link says Ansiblex bridges are on', async () => {
      const records = [gate(FROM, STOP)];
      gates.records = records;
      const { result } = await trip({ jb: true });
      expect(lastRequest().bridges).toBe(records);
      expect(result.current.bridges).toBe(records);
      expect(result.current.bridgeQuery.enabled).toBe(true);
    });

    it('uses the saved gates when the saved setting is on and the link is silent', async () => {
      await db.settings.put({ key: ROUTE_BRIDGES_KEY, value: true });
      gates.records = [gate(FROM, STOP)];
      await trip();
      await waitFor(() => expect(lastRequest().bridges).toHaveLength(1));
    });

    it('uses no gates when the link turns bridges off over a saved on', async () => {
      await db.settings.put({ key: ROUTE_BRIDGES_KEY, value: true });
      gates.records = [gate(FROM, STOP)];
      await trip({ jb: false });
      expect(lastRequest().bridges).toBeNull();
    });

    it('uses no gates while bridges are off', async () => {
      gates.records = [gate(FROM, STOP)];
      await trip();
      expect(lastRequest().bridges).toBeNull();
    });

    it('waits for the saved gates to load even while bridges are off', async () => {
      gates.records = undefined;
      const { result } = renderHook(() =>
        useTripRoute({ params: PARAMS, fromId: FROM, stops: [STOP] })
      );
      await waitFor(() => {
        expect(result.current.routeQuery.hydrated).toBe(true);
        expect(result.current.bridgeQuery.hydrated).toBe(true);
      });
      expect(lastRequest().route.hydrated).toBe(false);
      expect(lastRequest().bridges).toBeNull();
    });
  });

  describe('wormholes', () => {
    it('plans through the holes once the list is in, and keeps the whole list for pins', async () => {
      const open = [hole('a')];
      const listed = [hole('a'), hole('b')];
      holes.state = { kind: 'ready', holes: open, listed, fetchedAt: new Date(0), now: 0 };
      const { result } = await trip({ wh: true, whsize: 'large', whlife: 3, whhub: 'thera' });
      expect(lastRequest().holes).toBe(open);
      expect(lastRequest().listed).toBe(listed);
      expect(result.current.holeQuery.enabled).toBe(true);
      expect(result.current.holeQuery.settings).toEqual({
        shipSize: 'large',
        minLifeHours: 3,
        hubs: 'thera',
      });
    });

    it('plans without holes, and no list for pins, until the list is in', async () => {
      holes.state = { kind: 'loading' };
      await trip({ wh: true });
      expect(lastRequest().holes).toEqual([]);
      expect(lastRequest().listed).toBeNull();
    });
  });
});
