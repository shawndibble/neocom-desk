import { describe, it, expect } from 'vitest';
import { biggestLosses, groupCostBreakdown } from './groupSummary';
import type { MaterialCostLine } from './types';

function line(typeID: number, lineCost: number, extra: Partial<MaterialCostLine> = {}) {
  return {
    typeID,
    baseQuantity: 1,
    quantity: 1,
    ownedQuantity: 0,
    remainingQuantity: 1,
    unitPrice: lineCost,
    lineCost,
    unpriced: false,
    ...extra,
  };
}

describe('groupCostBreakdown', () => {
  const kinds: Record<number, 'planetary' | 'component'> = { 2: 'planetary', 3: 'component' };
  const kindOf = (typeID: number) => kinds[typeID] ?? null;
  const lines = [
    line(1, 100, { acquisitionTier: { me: 10, te: 20 } }),
    line(34, 40),
    line(2, 30),
    line(3, 20),
    line(4, 5),
  ];

  it('splits material cost by kind, with rows that add up to the total', () => {
    expect(groupCostBreakdown(lines, kindOf, 207)).toEqual({
      blueprints: 100,
      minerals: 40,
      components: 20,
      planetary: 30,
      other: 5,
      bought: 0,
      partJobs: 12,
    });
  });

  it('keeps a product the group buys out of what it builds', () => {
    const breakdown = groupCostBreakdown(lines, kindOf, 195, new Map([[3, 20]]));

    expect(breakdown).toMatchObject({ components: 0, bought: 20, partJobs: 0 });
  });
});

describe('biggestLosses', () => {
  it('ranks the members that cost more to build than to buy, with the share of the whole build', () => {
    expect(
      biggestLosses([
        { planId: 'a', buildCost: 110, buyCost: 100 },
        { planId: 'b', buildCost: 200, buyCost: 40 },
        { planId: 'c', buildCost: 50, buyCost: 90 },
        { planId: 'd', buildCost: 40, buyCost: null },
      ])
    ).toEqual({
      losses: [
        { planId: 'b', buildCost: 200, buyCost: 40, loss: 160 },
        { planId: 'a', buildCost: 110, buyCost: 100, loss: 10 },
      ],
      topShare: 0.5,
    });
  });

  it('has no share when nothing loses', () => {
    expect(biggestLosses([])).toEqual({ losses: [], topShare: null });
  });
});
