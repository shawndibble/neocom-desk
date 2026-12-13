import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';

const location = vi.hoisted(() => vi.fn());
const route = vi.hoisted(() => vi.fn());
const send = vi.hoisted(() => vi.fn());
vi.mock('@/features/character/location', () => ({ loadCharacterSolarSystemId: location }));
vi.mock('@/features/route/localRoute', () => ({ findLocalRoute: route }));
vi.mock('@/features/route/placeSystem', () => ({
  resolvePlaceSystemId: async (id: number) => (id === 60003760 ? 3 : id),
}));
vi.mock('@/features/route/routeRules', () => ({ loadRouteRules: async () => ({}) }));
vi.mock('@/sde/solarSystems', () => ({
  loadSolarSystemsById: async () => new Map([[2, { name: 'Two' }]]),
}));
vi.mock('./sendWaypoints', () => ({ setWaypointsInGame: send }));

import { planEveryStep, sendEveryStep } from './everyStep';

const routes = (paths: Record<string, number[]>) =>
  route.mockImplementation(async (from: number, to: number) => ({
    kind: 'route',
    systems: paths[`${from}-${to}`],
  }));

const failureText = () => 'failed';

beforeEach(() => {
  vi.clearAllMocks();
  location.mockResolvedValue(1);
  send.mockResolvedValue({ ok: true, set: 1 });
});

describe('planEveryStep', () => {
  it('lists every system from where the pilot is, ending on the station itself', async () => {
    routes({ '1-3': [1, 2, 3] });
    expect(await planEveryStep(91, [60003760])).toEqual({
      kind: 'route',
      waypoints: [2, 60003760],
    });
  });

  it('sets the station when the pilot is already in its system', async () => {
    location.mockResolvedValue(3);
    routes({ '3-3': [3] });
    expect(await planEveryStep(91, [60003760])).toEqual({ kind: 'route', waypoints: [60003760] });
  });

  it('says so when the pilot’s system is unknown', async () => {
    location.mockResolvedValue(null);
    expect(await planEveryStep(91, [3])).toEqual({ kind: 'no-location' });
  });

  it('never falls back to the destination when there is no route', async () => {
    route.mockResolvedValue({ kind: 'no-route' });
    expect(await planEveryStep(91, [3])).toEqual({ kind: 'no-route' });
  });
});

describe('sendEveryStep', () => {
  it('sends nothing when the pilot is already in the destination system', async () => {
    location.mockResolvedValue(3);
    routes({ '3-3': [3] });
    const sent = await sendEveryStep(91, [3], null, i18n.t, failureText);
    expect(sent).toMatchObject({ tone: 'status', pending: null });
    expect(send).not.toHaveBeenCalled();
  });

  it('sends a route that retraces a system in parts, without planning again', async () => {
    routes({ '1-3': [1, 2, 3], '3-1': [3, 2, 1] });
    const first = await sendEveryStep(91, [3, 1], null, i18n.t, failureText);
    expect(send).toHaveBeenLastCalledWith(91, [2, 3]);
    expect(first.pending?.next).toBe(1);

    const second = await sendEveryStep(91, [3, 1], first.pending, i18n.t, failureText);
    expect(send).toHaveBeenLastCalledWith(91, [2, 1]);
    expect(second.pending).toBeNull();
    expect(location).toHaveBeenCalledTimes(1);
  });
});
