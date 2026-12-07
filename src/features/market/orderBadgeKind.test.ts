import { describe, it, expect } from 'vitest';
import { badgeDetailText, badgeSortValue, orderBadgeFor } from './orderBadgeKind';
import type { OpenOrderRow } from './openOrdersModel';

const BASE_ROW: OpenOrderRow = {
  orderId: 101,
  characterId: 1,
  characterName: 'Alpha',
  typeId: 34,
  typeName: 'Tritanium',
  isBuyOrder: false,
  price: 500,
  volumeRemain: 10,
  volumeTotal: 10,
  locationId: 60003760,
  regionId: 10000002,
  systemId: null,
  stationName: 'Jita IV - Moon 4',
  issued: new Date().toISOString(),
  durationDays: 90,
  expiry: { expiresAt: Date.now() + 60 * 86_400_000, daysLeft: 60, expired: false },
  floor: null,
  costBasis: null,
  station: { bestPrice: null, beatsMe: false, gapIsk: 0, gapPct: 0 },
  deepUndercut: null,
  worstScope: null,
  problem: 'healthy',
  problems: ['healthy'],
  iskTiedUp: 5000,
  belowFloor: false,
  frequentlyUndercut: false,
};

describe('orderBadgeFor', () => {
  it('badges a below-floor sell row with the shortfall percentage', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'belowFloor',
      problems: ['belowFloor'],
      floor: { relist: 700, fill: 600 },
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'belowFloor', detail: '-28.6%' });
    expect(orderBadgeFor(row)?.gapPct).toBeCloseTo(28.57, 1);
  });

  it('returns null for belowFloor with no floor to measure the shortfall against', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'belowFloor',
      problems: ['belowFloor'],
      floor: null,
    };
    expect(orderBadgeFor(row)).toBeNull();
  });

  it('badges undercutStation with the station gap percentage', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'undercutStation',
      problems: ['undercutStation'],
      station: { bestPrice: 450, beatsMe: true, gapIsk: 50, gapPct: 10 },
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'undercutStation', detail: '-10.0%' });
  });

  it('badges undercutSystem with the deep-undercut worst gap percentage', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'undercutSystem',
      problems: ['undercutSystem'],
      deepUndercut: {
        worst: {
          scope: 'system',
          price: 440,
          gapIsk: 60,
          gapPct: 12,
          volumeRemain: 3,
          locationId: 60003469,
          systemId: 30000144,
          ordersBeatingMe: 1,
          unitsBeatingMe: 3,
        },
        byScope: {},
      },
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'undercutSystem', detail: '-12.0%' });
  });

  it('badges undercutSystem with no detail when the worst gap is unresolved', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'undercutSystem',
      problems: ['undercutSystem'],
      deepUndercut: { worst: null, byScope: {} },
    };
    expect(orderBadgeFor(row)).toEqual({ kind: 'undercutSystem' });
  });

  it('badges undercutRegion with the deep-undercut worst gap percentage', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'undercutRegion',
      problems: ['undercutRegion'],
      deepUndercut: {
        worst: {
          scope: 'region',
          price: 450,
          gapIsk: 50,
          gapPct: 10,
          volumeRemain: 5,
          locationId: 60003469,
          systemId: 30000144,
          ordersBeatingMe: 1,
          unitsBeatingMe: 5,
        },
        byScope: {},
      },
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'undercutRegion', detail: '-10.0%' });
  });

  it('badges expiringOrStale as "expiring" with days-left when known', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'expiringOrStale',
      problems: ['expiringOrStale'],
      expiry: { expiresAt: Date.now() + 3 * 86_400_000, daysLeft: 3, expired: false },
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'expiring', detail: '3d' });
  });

  it('badges expiringOrStale with no detail when days-left is unknown', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'expiringOrStale',
      problems: ['expiringOrStale'],
      expiry: null,
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'expiring', detail: undefined });
  });

  it('badges a buy order as outbid, reading the gap off the station tier when that is the worst scope', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      isBuyOrder: true,
      problem: 'outbid',
      problems: ['outbid'],
      worstScope: 'station',
      station: { bestPrice: 550, beatsMe: true, gapIsk: 50, gapPct: 10 },
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'outbid', detail: '+10.0%' });
  });

  it('badges a buy order as outbid, reading the gap off the deep-undercut worst when that is the worst scope', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      isBuyOrder: true,
      problem: 'outbid',
      problems: ['outbid'],
      worstScope: 'region',
      deepUndercut: {
        worst: {
          scope: 'region',
          price: 450,
          gapIsk: 50,
          gapPct: 8,
          volumeRemain: 5,
          locationId: 60003469,
          systemId: 30000144,
          ordersBeatingMe: 1,
          unitsBeatingMe: 5,
        },
        byScope: {},
      },
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'outbid', detail: '+8.0%' });
  });

  it('badges a frequently-undercut healthy row ahead of noCostBasis', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'healthy',
      problems: ['healthy'],
      costBasis: null,
      frequentlyUndercut: true,
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'frequentlyUndercut' });
  });

  it('badges a frequently-undercut healthy row ahead of best, never as best', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'healthy',
      problems: ['healthy'],
      costBasis: {
        unitCost: 400,
        runId: 'run-1',
        runQuantity: 10,
        materialCost: 3000,
        jobFee: 1000,
      },
      station: { bestPrice: 1000, beatsMe: false, gapIsk: 0, gapPct: 0 },
      frequentlyUndercut: true,
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'frequentlyUndercut' });
  });

  it('carries no detail string, so the badge never claims a sample count', () => {
    const row: OpenOrderRow = { ...BASE_ROW, frequentlyUndercut: true };
    expect(orderBadgeFor(row)?.detail).toBeUndefined();
  });

  it('badges an unchecked healthy row as notChecked, never as best or noCostBasis', () => {
    const badge = orderBadgeFor({
      ...BASE_ROW,
      problem: 'healthy',
      competitionUnchecked: true,
      costBasis: null,
      station: { bestPrice: null, beatsMe: false, gapIsk: 0, gapPct: 0 },
    });
    expect(badge?.kind).toBe('notChecked');
  });

  it('badges a healthy sell row with no linked cost basis as noCostBasis', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'healthy',
      problems: ['healthy'],
      costBasis: null,
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'noCostBasis' });
  });

  it('never badges a healthy buy order as noCostBasis, even with costBasis null', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      isBuyOrder: true,
      problem: 'healthy',
      problems: ['healthy'],
      costBasis: null,
      station: { bestPrice: null, beatsMe: false, gapIsk: 0, gapPct: 0 },
    };
    expect(orderBadgeFor(row)).toBeNull();
  });

  it('badges a healthy sell row as best when nobody at the station is cheaper', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'healthy',
      problems: ['healthy'],
      costBasis: {
        unitCost: 400,
        runId: 'run-1',
        runQuantity: 10,
        materialCost: 3000,
        jobFee: 1000,
      },
      station: { bestPrice: 520, beatsMe: false, gapIsk: 20, gapPct: 4 },
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'best' });
  });

  it('returns null for a healthy sell row with a cost basis and no station price to compare against', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      problem: 'healthy',
      problems: ['healthy'],
      costBasis: {
        unitCost: 400,
        runId: 'run-1',
        runQuantity: 10,
        materialCost: 3000,
        jobFee: 1000,
      },
      station: { bestPrice: null, beatsMe: false, gapIsk: 0, gapPct: 0 },
    };
    expect(orderBadgeFor(row)).toBeNull();
  });
});

describe('orderBadgeFor — buy orders (#1733)', () => {
  it('badges a healthy buy row as topBid, never as the sell-side best price', () => {
    const row: OpenOrderRow = {
      ...BASE_ROW,
      isBuyOrder: true,
      problem: 'healthy',
      problems: ['healthy'],
      station: { bestPrice: 480, beatsMe: false, gapIsk: 20, gapPct: 4 },
    };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'topBid' });
  });
});

describe('orderBadgeFor — turnInPays', () => {
  it('wears Turn in with what one item pays over the price, approximate', () => {
    const row = { ...BASE_ROW, problem: 'turnInPays' as const, price: 57_990, turnInEach: 60_000 };
    expect(orderBadgeFor(row)).toMatchObject({ kind: 'turnIn', detail: '~2K' });
  });

  it('reads "~2K more" through badgeDetailText; other details are unchanged', () => {
    const t = (key: string, options?: Record<string, unknown>) => `${key}:${String(options?.gain)}`;
    expect(badgeDetailText(t, 'turnIn', '~2K')).toBe('market.orders.badge.turnInMore:~2K');
    expect(badgeDetailText(t, 'outbid', '+1.0%')).toBe('+1.0%');
    expect(badgeDetailText(t, 'turnIn', undefined)).toBeUndefined();
  });
});

describe('badgeSortValue', () => {
  const gap = (pct: number): OpenOrderRow => ({
    ...BASE_ROW,
    problem: 'undercutStation',
    problems: ['undercutStation'],
    station: { bestPrice: 400, beatsMe: true, gapIsk: pct, gapPct: pct },
  });
  const expiring: OpenOrderRow = {
    ...BASE_ROW,
    problem: 'expiringOrStale',
    problems: ['expiringOrStale'],
  };

  it('is the percent the badge shows', () => {
    expect(badgeSortValue(gap(12))).toBe(12);
  });

  it('puts badges with no percent below every percent', () => {
    expect(badgeSortValue(expiring)).toBeLessThan(badgeSortValue(gap(0)));
  });

  it('keeps the problem order among badges with no percent', () => {
    expect(badgeSortValue(expiring)).toBeGreaterThan(
      badgeSortValue({ ...expiring, problem: 'turnInPays' })
    );
  });
});
