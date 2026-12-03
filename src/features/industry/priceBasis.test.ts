import { describe, it, expect } from 'vitest';
import {
  materialPriceBasisOf,
  materialPricePctOf,
  materialPricesFor,
  originalSpreadJobsOf,
  scaledMaterialPrices,
} from '@/features/industry/priceBasis';

const snapshot = {
  hubPrices: { 34: 5 },
  hubBuyPrices: { 34: 4 },
};

describe('materialPriceBasisOf', () => {
  it('reads a stored buy basis', () => {
    expect(materialPriceBasisOf('buy')).toBe('buy');
  });

  it('falls back to sell for absent or unrecognised values', () => {
    expect(materialPriceBasisOf(undefined)).toBe('sell');
    expect(materialPriceBasisOf('sell')).toBe('sell');
    expect(materialPriceBasisOf('midpoint')).toBe('sell');
  });
});

describe('materialPricesFor', () => {
  it('returns the sell map by default', () => {
    expect(materialPricesFor(snapshot, undefined)).toBe(snapshot.hubPrices);
  });

  it('returns the buy map on a buy basis at a zero fee', () => {
    expect(materialPricesFor(snapshot, 'buy')).toBe(snapshot.hubBuyPrices);
  });

  it('adds the buy-order placement fee on a buy basis', () => {
    expect(materialPricesFor(snapshot, 'buy', 1.5)[34]).toBeCloseTo(4.06);
  });

  it('reuses one fee-added map per snapshot and fee rate, not a copy per call', () => {
    const first = materialPricesFor(snapshot, 'buy', 1.5);
    expect(materialPricesFor(snapshot, 'buy', 1.5)).toBe(first);
    expect(materialPricesFor(snapshot, 'buy', 2)).not.toBe(first);
    expect(materialPricesFor({ ...snapshot, hubBuyPrices: { 34: 4 } }, 'buy', 1.5)).not.toBe(first);
  });

  it('leaves Buy now untouched whatever the fee', () => {
    expect(materialPricesFor(snapshot, 'sell', 1.5)).toBe(snapshot.hubPrices);
  });

  it('yields an empty map before prices land', () => {
    expect(materialPricesFor(null, 'buy')).toEqual({});
  });
});

describe('materialPricePctOf', () => {
  it('is 100 when unset or unusable', () => {
    expect(materialPricePctOf(undefined)).toBe(100);
    expect(materialPricePctOf(0)).toBe(100);
    expect(materialPricePctOf(-5)).toBe(100);
    expect(materialPricePctOf(Number.NaN)).toBe(100);
  });

  it('reads a stored percent', () => {
    expect(materialPricePctOf(90)).toBe(90);
  });
});

describe('scaledMaterialPrices', () => {
  it('returns the same map at 100%', () => {
    const prices = { 34: 5 };
    expect(scaledMaterialPrices(prices, undefined)).toBe(prices);
  });

  it('scales every price by the percent', () => {
    expect(scaledMaterialPrices({ 34: 5, 35: 10 }, 90)).toEqual({ 34: 4.5, 35: 9 });
  });
});

describe('originalSpreadJobsOf', () => {
  it('is off unless a whole number of at least two jobs', () => {
    expect(originalSpreadJobsOf(undefined)).toBeUndefined();
    expect(originalSpreadJobsOf(1)).toBeUndefined();
    expect(originalSpreadJobsOf(2.5)).toBeUndefined();
    expect(originalSpreadJobsOf(5)).toBe(5);
  });
});
