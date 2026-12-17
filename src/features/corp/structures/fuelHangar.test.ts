import { describe, expect, it } from 'vitest';
import { fuelHangarSummary } from './fuelHangar';

const hangar = (total: number, loc = 9000) => ({
  hangar: { total, byLocation: new Map([[loc, total]]), byType: new Map([[4312, total]]) },
});

describe('fuelHangarSummary', () => {
  it('computes the shortfall and names the most held block', () => {
    const summary = fuelHangarSummary({
      corporationIds: [1],
      hangars: new Map([[1, hangar(64000)]]),
      needed: 100000,
      targets: { '1': { '4312': 80000 } },
    });
    expect(summary).toMatchObject({
      stock: 64000,
      toBuy: 36000,
      buyBlockName: 'Oxygen Fuel Block',
      target: { owned: 64000, target: 80000 },
    });
  });

  it('is null when any corp has no asset read', () => {
    expect(
      fuelHangarSummary({
        corporationIds: [1, 2],
        hangars: new Map([[1, hangar(5)]]),
        needed: 10,
        targets: {},
      })
    ).toBeNull();
  });

  it('shows no target across several corps', () => {
    const summary = fuelHangarSummary({
      corporationIds: [1, 2],
      hangars: new Map([
        [1, hangar(5)],
        [2, hangar(7, 9001)],
      ]),
      needed: 10,
      targets: { '1': { '4312': 80000 } },
    });
    expect(summary?.target).toBeNull();
    expect(summary?.stock).toBe(12);
  });
});
