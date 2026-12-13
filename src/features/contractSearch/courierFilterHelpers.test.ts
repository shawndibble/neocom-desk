import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import type { SpaceKind } from '@/engine/space';
import { formatCount } from '@/lib/formatCount';
import { formatIskCompact } from '@/lib/isk';
import {
  activeCourierFilters,
  withinPickupJumps,
  type CourierUiFilter,
} from './courierFilterHelpers';
import type { CourierRouteRow } from '@/engine/contracts/courierSearch';
import { DEFAULT_COURIER_FILTER } from './courierFilterPref';

const DEFAULT: CourierUiFilter = { routeQuery: '', ...DEFAULT_COURIER_FILTER };
const OFFERED: readonly SpaceKind[] = ['highsec', 'lowsec', 'nullsec'];
const names = {
  fromSystemName: 'Jita',
  toSystems: [{ id: 30002187, name: 'Amarr' }],
  regionNames: new Map([
    [10000002, 'The Forge'],
    [10000043, 'Domain'],
  ]),
  spaceKinds: OFFERED,
};

describe('activeCourierFilters', () => {
  const pills = (over: Partial<CourierUiFilter>) =>
    activeCourierFilters({ ...DEFAULT, ...over }, i18n.t, names).map(({ label, value }) => [
      label,
      value,
    ]);

  it('is empty at the defaults', () => {
    expect(pills({})).toEqual([]);
  });

  it('never makes the route search a pill — its box shows it', () => {
    expect(pills({ routeQuery: 'jita' })).toEqual([]);
  });

  it('names each filter set, in the order a hauler reads a lane', () => {
    expect(
      pills({
        fromSystemId: 30000142,
        toSystemId: 30002187,
        originRegionId: 10000002,
        destinationRegionId: 10000043,
        destinationSpace: ['highsec', 'lowsec'],
        minReward: '5000000',
        maxCollateral: '1000000000',
        maxVolume: '12500',
        minDays: '3',
        maxPickupJumps: '6',
        overRate: 'hide',
        hideUncompletable: true,
      })
    ).toEqual([
      ['From system', 'Jita'],
      ['To system', 'Amarr'],
      ['Pickup Range', formatCount(6)],
      ['From region', 'The Forge'],
      ['To region', 'Domain'],
      ['Destination space', 'Highsec, Lowsec'],
      ['Min reward', formatIskCompact(5_000_000)],
      ['Max collateral', formatIskCompact(1_000_000_000)],
      ['Max volume (m³)', formatCount(12_500)],
      ['Min days', formatCount(3)],
      ['Pay vs going rate', 'Hide far above'],
      ['Hide risky routes', undefined],
    ]);
  });

  it('shows a half-typed bound as typed rather than dropping it', () => {
    expect(pills({ minReward: '1e' })).toEqual([['Min reward', '1e']]);
  });

  it('ignores a whitespace-only bound', () => {
    expect(pills({ minReward: '  ' })).toEqual([]);
  });

  it('measures destination space against the bands on offer', () => {
    expect(pills({ destinationSpace: OFFERED })).toEqual([]);
    expect(pills({ destinationSpace: ['nullsec'] })).toEqual([['Destination space', 'Nullsec']]);
    expect(pills({ destinationSpace: [] })).toEqual([['Destination space', 'None']]);
  });

  it('names an unknown region by its id', () => {
    expect(pills({ originRegionId: 1 })).toEqual([['From region', '#1']]);
  });

  it('each clear restores just its own default', () => {
    const filter: CourierUiFilter = {
      routeQuery: 'jita',
      fromSystemId: 30000142,
      toSystemId: 30002187,
      originRegionId: 10000002,
      destinationRegionId: 10000043,
      destinationSpace: ['highsec'],
      hideUncompletable: true,
      overRate: 'only',
      minReward: '1e',
      maxCollateral: '1',
      maxVolume: '2',
      minDays: '3',
      maxPickupJumps: '4',
    };
    const active = activeCourierFilters(filter, i18n.t, names);
    expect(active).toHaveLength(12);
    for (const pill of active) {
      const cleared = pill.clear(filter);
      expect(cleared.routeQuery).toBe('jita');
      expect(activeCourierFilters(cleared, i18n.t, names).map((p) => p.label)).toEqual(
        active.filter((p) => p !== pill).map((p) => p.label)
      );
    }
    expect(active.reduce((value, pill) => pill.clear(value), filter)).toEqual({
      ...DEFAULT,
      routeQuery: 'jita',
    });
  });
});

describe('withinPickupJumps', () => {
  const rows = [
    { origin: { systemId: 1 } },
    { origin: { systemId: 2 } },
  ] as unknown as CourierRouteRow[];
  const jumps = new Map([
    [1, 2],
    [2, 9],
  ]);

  it('filters by the limit once jumps are ready', () => {
    expect(withinPickupJumps(rows, { jumps, jumpsStatus: 'ready' }, 5)).toEqual([rows[0]]);
  });

  it.each(['no-origin', 'unknown', 'loading'] as const)(
    'keeps every row while jumps are %s',
    (jumpsStatus) => {
      expect(withinPickupJumps(rows, { jumps: null, jumpsStatus }, 5)).toEqual(rows);
    }
  );
});
