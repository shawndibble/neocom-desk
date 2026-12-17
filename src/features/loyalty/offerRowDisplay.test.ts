import { describe, expect, it } from 'vitest';
import {
  costSortValue,
  isAffordable,
  isLowVolume,
  itemShortfalls,
  lpShortfall,
  LOW_SELLS_PER_DAY,
} from './offerRowDisplay';
import type { LoyaltyOfferRow } from './offerRows';

const row = (over: { sellsPerDay?: number | null; lpCost?: number }) =>
  ({
    sellsPerDay: over.sellsPerDay ?? null,
    offer: { lp_cost: over.lpCost ?? 1000 },
  }) as unknown as LoyaltyOfferRow;

describe('isLowVolume', () => {
  it('flags an offer that sells under a unit a day, a real zero included', () => {
    expect(isLowVolume(row({ sellsPerDay: 0 }))).toBe(true);
    expect(isLowVolume(row({ sellsPerDay: LOW_SELLS_PER_DAY - 0.1 }))).toBe(true);
  });
  it('does not flag one at the threshold or above, or one with no volume data', () => {
    expect(isLowVolume(row({ sellsPerDay: LOW_SELLS_PER_DAY }))).toBe(false);
    expect(isLowVolume(row({ sellsPerDay: 15 }))).toBe(false);
    expect(isLowVolume(row({ sellsPerDay: null }))).toBe(false);
  });
});

describe('lpShortfall', () => {
  it('is the LP still missing for an offer the pilot cannot yet afford', () => {
    expect(lpShortfall(row({ lpCost: 2400 }), 1200)).toBe(1200);
  });
  it('is null when affordable, when LP is unknown, and when the pilot holds none', () => {
    expect(lpShortfall(row({ lpCost: 1000 }), 1000)).toBeNull();
    expect(lpShortfall(row({ lpCost: 1000 }), null)).toBeNull();
    expect(lpShortfall(row({ lpCost: 1000 }), 0)).toBeNull();
  });
});

const itemRow = (items: { quantity: number; owned?: number | null }[], over = {}) =>
  ({
    offer: { lp_cost: 0 },
    profit: { affordableLp: null },
    requiredItems: items.map((item, index) => ({
      typeId: index + 1,
      name: `Item ${index + 1}`,
      ...item,
    })),
    ...over,
  }) as unknown as LoyaltyOfferRow;

describe('itemShortfalls and isAffordable', () => {
  it('reports how many of each required item the pilot is short', () => {
    expect(
      itemShortfalls(
        itemRow([
          { quantity: 600, owned: 250 },
          { quantity: 5, owned: 5 },
        ])
      )
    ).toEqual([{ typeId: 1, name: 'Item 1', missing: 350 }]);
  });
  it('treats unknown holdings as affordable and a shortfall as not', () => {
    expect(isAffordable(itemRow([{ quantity: 600, owned: null }]))).toBe(true);
    expect(isAffordable(itemRow([{ quantity: 600, owned: 599 }]))).toBe(false);
    expect(isAffordable(itemRow([{ quantity: 600, owned: 600 }]))).toBe(true);
  });
  it('is not affordable when the LP is short even if the items are held', () => {
    expect(
      isAffordable(itemRow([{ quantity: 1, owned: 1 }], { profit: { affordableLp: false } }))
    ).toBe(false);
  });
});

describe('costSortValue', () => {
  it('sorts by LP, or by the item count when the offer costs no LP', () => {
    expect(costSortValue(row({ lpCost: 2400 }))).toBe(2400);
    expect(costSortValue(itemRow([{ quantity: 600 }, { quantity: 40 }]))).toBe(640);
  });
});
