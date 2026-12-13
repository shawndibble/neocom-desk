import { beforeEach, describe, expect, it, vi } from 'vitest';

const location = vi.hoisted(() => vi.fn());
const route = vi.hoisted(() => vi.fn());
vi.mock('@/esi/endpoints', () => ({ getCharacterLocation: location }));
vi.mock('@/features/route/localRoute', () => ({ findLocalRoute: route }));
vi.mock('@/features/route/placeSystem', () => ({
  resolvePlaceSystemId: async (id: number) => (id === 60003760 ? 3 : id),
}));
vi.mock('@/features/route/jumpBasis', () => ({
  loadJumpBasis: async () => ({ rules: {}, network: {} }),
}));
vi.mock('@/features/route/routeBridgeSettings', () => ({
  useRouteBridgesEnabled: { getState: () => ({ value: false }) },
}));
vi.mock('@/features/route/ansiblexGates', () => ({ gatesOf: async () => [] }));
vi.mock('@/sde/jumpGraph', () => ({
  loadJumpGraph: async () =>
    new Map([
      [1, [2]],
      [2, [1, 3]],
      [3, [2]],
    ]),
}));

import { planEveryStep } from './everyStep';

const at = (systemId: number) =>
  location.mockResolvedValue({ data: { solar_system_id: systemId } });

const routes = (paths: Record<string, number[]>) =>
  route.mockImplementation(async (from: number, to: number) => ({
    kind: 'route',
    systems: paths[`${from}-${to}`],
  }));

beforeEach(() => {
  vi.clearAllMocks();
  at(1);
});

describe('planEveryStep', () => {
  it('lists every system from where the pilot is, ending on the station itself', async () => {
    routes({ '1-3': [1, 2, 3] });
    expect(await planEveryStep(91, [60003760])).toEqual({
      kind: 'route',
      waypoints: [2, 60003760],
      cutOff: null,
    });
  });

  it('sets the station when the pilot is already in its system', async () => {
    at(3);
    routes({ '3-3': [3] });
    expect(await planEveryStep(91, [60003760])).toMatchObject({ waypoints: [60003760] });
  });

  it('has nothing to set when the pilot is already in the destination system', async () => {
    at(3);
    routes({ '3-3': [3] });
    expect(await planEveryStep(91, [3])).toMatchObject({ waypoints: [] });
  });

  it('stops at a hop that is no stargate', async () => {
    routes({ '1-9': [1, 2, 9] });
    expect(await planEveryStep(91, [9])).toEqual({
      kind: 'route',
      waypoints: [2],
      cutOff: { entrance: 2, exit: 9, kind: 'hole' },
    });
  });

  it('says so when the pilot’s system cannot be read, never using a cached one', async () => {
    location.mockRejectedValue(new Error('down'));
    expect(await planEveryStep(91, [3])).toEqual({ kind: 'no-location' });
  });

  it('never falls back to the destination when there is no route', async () => {
    route.mockResolvedValue({ kind: 'no-route' });
    expect(await planEveryStep(91, [3])).toEqual({ kind: 'no-route' });
  });
});
