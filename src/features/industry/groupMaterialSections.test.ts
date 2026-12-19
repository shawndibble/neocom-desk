import { describe, it, expect } from 'vitest';
import { matchesMaterialFilter, shoppingRows } from './groupMaterialSections';
import type { BuyMaterialRow } from './useGroupBuyRows';

function row(typeID: number, extra: Partial<BuyMaterialRow> = {}): BuyMaterialRow {
  return {
    typeID,
    baseQuantity: 10,
    quantity: 10,
    ownedQuantity: 0,
    remainingQuantity: 10,
    unitPrice: 2,
    lineCost: 20,
    unpriced: false,
    buyToShow: 10,
    ...extra,
  };
}

describe('shoppingRows', () => {
  it('costs only what is still to buy and files each line in its section', () => {
    const [mineral, part] = shoppingRows(
      [row(34), row(2, { buyToShow: 5 })],
      () => 'component',
      () => 3,
      []
    );

    expect(mineral).toMatchObject({ section: 'minerals', cost: 20, usedBy: 3 });
    expect(part).toMatchObject({ section: 'components', cost: 10 });
  });

  it('prices a part-built line at what the bought units cost, not the built ones', () => {
    const [line] = shoppingRows(
      [row(2, { lineCost: 1000, remainingQuantity: 15, buyToShow: 5, unpriced: true })],
      () => null,
      () => 1,
      [row(2, { lineCost: 500, remainingQuantity: 5 })]
    );

    expect(line).toMatchObject({ cost: 500, unpriced: false });
  });

  it('filters by what is short, unpriced or shared', () => {
    const [covered, unpriced] = shoppingRows(
      [row(34, { buyToShow: 0, unpriced: true }), row(35, { unpriced: true })],
      () => null,
      (typeID) => (typeID === 34 ? 2 : 1),
      []
    );

    expect(matchesMaterialFilter(covered!, 'short')).toBe(false);
    expect(matchesMaterialFilter(covered!, 'unpriced')).toBe(false);
    expect(matchesMaterialFilter(covered!, 'shared')).toBe(true);
    expect(matchesMaterialFilter(unpriced!, 'unpriced')).toBe(true);
  });
});
