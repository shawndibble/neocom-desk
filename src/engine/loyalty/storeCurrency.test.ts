import { describe, expect, it } from 'vitest';
import { currencyWorth, storeCurrencies } from './storeCurrency';

const CRYO = 90001;
const TRUE_CRYO = 90002;
const TRIT = 34;

const item = (typeId: number, quantity: number, unitPrice: number | null) => ({
  typeId,
  quantity,
  unitPrice,
});

describe('storeCurrencies', () => {
  it('finds unpriced items that offers costing no LP charge, most used first', () => {
    expect(
      storeCurrencies([
        { lpCost: 0, requiredItems: [item(TRUE_CRYO, 400, null)] },
        { lpCost: 0, requiredItems: [item(CRYO, 2500, null)] },
        { lpCost: 0, requiredItems: [item(CRYO, 100, null), item(TRIT, 10, 4)] },
      ])
    ).toEqual([CRYO, TRUE_CRYO]);
  });

  it('never treats an unpriced item on an LP offer as a currency', () => {
    expect(storeCurrencies([{ lpCost: 1000, requiredItems: [item(CRYO, 5, null)] }])).toEqual([]);
  });

  it('leaves out an offer with two unpriced items', () => {
    expect(
      storeCurrencies([
        { lpCost: 0, requiredItems: [item(CRYO, 5, null), item(TRUE_CRYO, 1, null)] },
      ])
    ).toEqual([]);
  });
});

describe('currencyWorth', () => {
  const currencies = new Set([CRYO, TRUE_CRYO]);
  const base = { iskCost: 100_000, buildCost: 0, lpCost: 0 };

  it('divides what the offer earns, less ISK and priced items, by the currency spent', () => {
    expect(
      currencyWorth(
        {
          ...base,
          netRevenue: 2_100_000,
          requiredItems: [item(CRYO, 100, null), item(TRIT, 1000, 4)],
        },
        currencies
      )
    ).toEqual({ typeId: CRYO, worth: 19_960 });
  });

  it('takes the build cost off a blueprint', () => {
    expect(
      currencyWorth(
        {
          ...base,
          buildCost: 500_000,
          netRevenue: 1_600_000,
          requiredItems: [item(TRUE_CRYO, 10, null)],
        },
        currencies
      )
    ).toEqual({ typeId: TRUE_CRYO, worth: 100_000 });
  });

  it('knows the currency but not the worth when nothing prices the product', () => {
    expect(
      currencyWorth({ ...base, netRevenue: null, requiredItems: [item(CRYO, 3, null)] }, currencies)
    ).toEqual({ typeId: CRYO, worth: null });
  });

  it('is null for an LP offer, an offer with no currency, or two unpriced items', () => {
    expect(
      currencyWorth(
        { ...base, lpCost: 500, netRevenue: 1, requiredItems: [item(CRYO, 1, null)] },
        currencies
      )
    ).toBeNull();
    expect(
      currencyWorth({ ...base, netRevenue: 1, requiredItems: [item(TRIT, 1, 4)] }, currencies)
    ).toBeNull();
    expect(
      currencyWorth(
        { ...base, netRevenue: 1, requiredItems: [item(CRYO, 1, null), item(77, 1, null)] },
        currencies
      )
    ).toBeNull();
  });
});
