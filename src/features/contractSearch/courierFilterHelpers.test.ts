import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import type { SpaceKind } from '@/engine/space';
import { formatCount } from '@/lib/formatCount';
import { formatIskCompact } from '@/lib/isk';
import {
  activeCourierFilters,
  DEFAULT_COURIER_UI_FILTER as DEFAULT,
  withinDelivery,
  withinJumps,
  type CourierUiFilter,
} from './courierFilterHelpers';
import type { CourierRouteRow } from '@/engine/contracts/courierSearch';

const OFFERED: readonly SpaceKind[] = ['highsec', 'lowsec', 'nullsec'];
const names = {
  fromSystemName: 'Jita',
  toSystemName: 'Amarr',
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
        maxPickupJumps: '5',
        overRate: 'hide',
        hideUncompletable: true,
      })
    ).toEqual([
      ['From system', 'Jita'],
      ['Pickup Range', 'Within 5 jumps'],
      ['To system', 'Amarr'],
      ['From region', 'The Forge'],
      ['To region', 'Domain'],
      ['Destination space', 'Highsec, Lowsec'],
      ['Min reward', formatIskCompact(5_000_000)],
      ['Max collateral', formatIskCompact(1_000_000_000)],
      ['Max m³', formatCount(12_500)],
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

  it('shows the Delivery Range only alongside a To system', () => {
    expect(pills({ maxDeliveryJumps: '3' })).toEqual([]);
    expect(pills({ toSystemId: 30002187, maxDeliveryJumps: 'system' })).toHaveLength(1);
    expect(pills({ toSystemId: 30002187, maxDeliveryJumps: '3' }).map(([label]) => label)).toEqual([
      'To system',
      'Delivery Range',
    ]);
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
      maxPickupJumps: '3',
      maxDeliveryJumps: '10',
    };
    const active = activeCourierFilters(filter, i18n.t, names);
    expect(active).toHaveLength(13);
    for (const pill of active) {
      const cleared = pill.clear(filter);
      expect(cleared.routeQuery).toBe('jita');
      const gone = pill.label === 'To system' ? ['To system', 'Delivery Range'] : [pill.label];
      expect(activeCourierFilters(cleared, i18n.t, names).map((p) => p.label)).toEqual(
        active.map((p) => p.label).filter((label) => !gone.includes(label))
      );
    }
    expect(active.reduce((value, pill) => pill.clear(value), filter)).toEqual({
      ...DEFAULT,
      routeQuery: 'jita',
    });
  });
});

describe('withinJumps', () => {
  const rows = [
    { origin: { systemId: 1 }, destination: { systemId: 2 } },
    { origin: { systemId: 2 }, destination: { systemId: 1 } },
  ] as unknown as CourierRouteRow[];
  const jumps = new Map([
    [1, 2],
    [2, 9],
  ]);

  it('limits the pickup end once jumps are ready', () => {
    expect(withinJumps(rows, 'origin', { jumps, jumpsStatus: 'ready' }, 5)).toEqual([rows[0]]);
  });

  it('limits the delivery end once jumps are ready', () => {
    expect(withinJumps(rows, 'destination', { jumps, jumpsStatus: 'ready' }, 5)).toEqual([rows[1]]);
  });

  it.each(['no-origin', 'unknown', 'loading'] as const)(
    'keeps every row while jumps are %s',
    (jumpsStatus) => {
      expect(withinJumps(rows, 'origin', { jumps: null, jumpsStatus }, 5)).toEqual(rows);
    }
  );
});

describe('withinDelivery', () => {
  const rows = [
    { destination: { systemId: 2 } },
    { destination: { systemId: 1 } },
  ] as unknown as CourierRouteRow[];
  const ready = {
    jumps: new Map([
      [2, 0],
      [1, 3],
    ]),
    jumpsStatus: 'ready' as const,
  };

  it('keeps every row without a To system', () => {
    expect(withinDelivery(rows, null, 3, ready)).toEqual(rows);
  });

  it.each([null, 0])('matches the To system exactly when the range is %s', (range) => {
    expect(withinDelivery(rows, 2, range, ready)).toEqual([rows[0]]);
  });

  it('keeps drop-offs within the range', () => {
    expect(withinDelivery(rows, 2, 3, ready)).toEqual(rows);
  });

  it.each(['unknown', 'loading'] as const)(
    'falls back to the exact match while jumps are %s',
    (jumpsStatus) => {
      expect(withinDelivery(rows, 2, 3, { jumps: null, jumpsStatus })).toEqual([rows[0]]);
    }
  );
});
