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
  it('finds unpriced items that two or more offers costing no LP charge', () => {
    expect(
      storeCurrencies([
        { lpCost: 0, requiredItems: [item(TRUE_CRYO, 400, null)] },
        { lpCost: 0, requiredItems: [item(TRUE_CRYO, 300, null)] },
        { lpCost: 0, requiredItems: [item(CRYO, 2500, null)] },
        { lpCost: 0, requiredItems: [item(CRYO, 100, null), item(TRIT, 10, 4)] },
      ])
    ).toEqual(new Set([CRYO, TRUE_CRYO]));
  });

  it('leaves out an unpriced item only one offer charges, so an ordinary store stays an LP store', () => {
    expect(
      storeCurrencies([
        { lpCost: 0, requiredItems: [item(CRYO, 5, null)] },
        { lpCost: 0, requiredItems: [item(TRIT, 5, 4)] },
      ])
    ).toEqual(new Set());
  });

  it('never treats an unpriced item on an LP offer as a currency', () => {
    expect(
      storeCurrencies([
        { lpCost: 1000, requiredItems: [item(CRYO, 5, null)] },
        { lpCost: 1000, requiredItems: [item(CRYO, 9, null)] },
      ])
    ).toEqual(new Set());
  });

  it('leaves out an offer with two unpriced items', () => {
    const both = [item(CRYO, 5, null), item(TRUE_CRYO, 1, null)];
    expect(
      storeCurrencies([
        { lpCost: 0, requiredItems: both },
        { lpCost: 0, requiredItems: both },
      ])
    ).toEqual(new Set());
  });
});

describe('currencyWorth', () => {
  const currencies = new Set([CRYO, TRUE_CRYO]);
  const base = { iskCost: 100_000, buildCost: 0, lpCost: 0 };

  it('divides what the offer earns, less ISK and priced items, by the currency spent', () => {
    const cryo = item(CRYO, 100, null);
    expect(
      currencyWorth(
        { ...base, netRevenue: 2_100_000, requiredItems: [cryo, item(TRIT, 1000, 4)] },
        currencies
      )
    ).toEqual({ item: cryo, worth: 19_960 });
  });

  it('takes the build cost off a blueprint', () => {
    const trueCryo = item(TRUE_CRYO, 10, null);
    expect(
      currencyWorth(
        { ...base, buildCost: 500_000, netRevenue: 1_600_000, requiredItems: [trueCryo] },
        currencies
      )
    ).toEqual({ item: trueCryo, worth: 100_000 });
  });

  it('knows the currency but not the worth when nothing prices the product', () => {
    const cryo = item(CRYO, 3, null);
    expect(currencyWorth({ ...base, netRevenue: null, requiredItems: [cryo] }, currencies)).toEqual(
      { item: cryo, worth: null }
    );
  });

  it('is null for an LP offer, an offer with no currency, two unpriced items, or an item that is no currency', () => {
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
    expect(
      currencyWorth({ ...base, netRevenue: 1, requiredItems: [item(77, 1, null)] }, currencies)
    ).toBeNull();
  });
});
