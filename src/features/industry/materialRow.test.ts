import { describe, it, expect } from 'vitest';
import { materialCostLines } from '@/engine/industry/sourcing';
import type { HubPrices, MaterialCostLine, MaterialSourcingMap } from '@/engine/industry/types';
import i18n from '@/i18n';
import {
  acquisitionTierLabel,
  buyPricedLine,
  buyingSaves,
  editablePrice,
  materialRowState,
} from './materialRow';

function line(quantity: number, hubPrices: HubPrices, sourcing?: MaterialSourcingMap) {
  const material: MaterialCostLine = materialCostLines(
    [{ typeID: 34, baseQuantity: quantity, quantity }],
    hubPrices,
    sourcing
  )[0];
  return (pricesReady = true) => materialRowState(material, sourcing, pricesReady);
}

describe('materialRowState', () => {
  it('reports a hub-priced row with its price and line total', () => {
    expect(line(1000, { 34: 5 })()).toEqual({
      priceSource: 'hub',
      unitPrice: 5,
      fullyOwned: false,
      lineCost: 5000,
    });
  });

  it('reports an overridden row as overridden', () => {
    const state = line(1000, { 34: 5 }, { 34: { overridePrice: 7 } })();
    expect(state.priceSource).toBe('override');
    expect(state.unitPrice).toBe(7);
    expect(state.lineCost).toBe(7000);
  });

  it('still reports an override that happens to equal the hub price', () => {
    expect(line(1000, { 34: 5 }, { 34: { overridePrice: 5 } })().priceSource).toBe('override');
  });

  it('suppresses a hub price when prices could not be loaded', () => {
    expect(line(1000, { 34: 5 })(false)).toEqual({
      priceSource: 'none',
      unitPrice: null,
      fullyOwned: false,
      lineCost: null,
    });
  });

  it('keeps an override price when prices could not be loaded — it is the player’s own number', () => {
    const state = line(1000, { 34: 5 }, { 34: { overridePrice: 7 } })(false);
    expect(state.priceSource).toBe('override');
    expect(state.unitPrice).toBe(7);
    expect(state.lineCost).toBe(7000);
  });

  it('reports an unpriced remainder as unknown, not as zero', () => {
    expect(line(1000, {})()).toEqual({
      priceSource: 'none',
      unitPrice: null,
      fullyOwned: false,
      lineCost: null,
    });
  });

  it('costs a fully owned row at zero even with no price anywhere', () => {
    const state = line(1000, {}, { 34: { ownedQuantity: 1000 } })();
    expect(state.fullyOwned).toBe(true);
    expect(state.priceSource).toBe('none');
    expect(state.lineCost).toBe(0);
  });

  it('costs a fully owned row at zero even when prices could not be loaded', () => {
    expect(line(1000, { 34: 5 }, { 34: { ownedQuantity: 1000 } })(false).lineCost).toBe(0);
  });

  it('prices only the remainder of a partly owned row', () => {
    const state = line(1000, { 34: 5 }, { 34: { ownedQuantity: 400 } })();
    expect(state.fullyOwned).toBe(false);
    expect(state.lineCost).toBe(3000);
  });

  it('treats an owned quantity above the requirement as fully owned, not as a negative remainder', () => {
    const state = line(1000, { 34: 5 }, { 34: { ownedQuantity: 5000 } })();
    expect(state.fullyOwned).toBe(true);
    expect(state.lineCost).toBe(0);
  });
});

describe('buyPricedLine', () => {
  const material: MaterialCostLine = materialCostLines(
    [{ typeID: 34, baseQuantity: 100, quantity: 100 }],
    { 34: 5 }
  )[0];

  it('leaves a row that already has a purchase price alone', () => {
    expect(buyPricedLine(material, undefined, { 34: 9 })).toBe(material);
  });

  it('gives a row being built the price it would have been bought at', () => {
    const built: MaterialCostLine = { ...material, unitPrice: null, lineCost: 0 };

    expect(buyPricedLine(built, undefined, { 34: 5 }).unitPrice).toBe(5);
  });

  it('prefers the plan’s own override to the hub price', () => {
    const built: MaterialCostLine = { ...material, unitPrice: null, lineCost: 0 };

    expect(buyPricedLine(built, { 34: { overridePrice: 7 } }, { 34: 5 }).unitPrice).toBe(7);
  });

  it('stays unpriced when the hub has no number and nothing was overridden', () => {
    const built: MaterialCostLine = { ...material, unitPrice: null, lineCost: 0 };

    expect(buyPricedLine(built, undefined, {}).unitPrice).toBeNull();
  });

  it('refuses a nonsense price rather than passing it on as a comparison', () => {
    const built: MaterialCostLine = { ...material, unitPrice: null, lineCost: 0 };

    expect(buyPricedLine(built, undefined, { 34: Number.NaN }).unitPrice).toBeNull();
    expect(buyPricedLine(built, undefined, { 34: -1 }).unitPrice).toBeNull();
  });
});

describe('acquisitionTierLabel', () => {
  it('says a spread original is charged a share of its price', () => {
    expect(acquisitionTierLabel(i18n.t, { me: 0, te: 0, spreadJobs: 4 })).toBe(
      'ME 0% / TE 0% · original, 1/4 of its price'
    );
  });

  it('reads the plain tier otherwise', () => {
    expect(acquisitionTierLabel(i18n.t, { me: 10, te: 20 })).toBe('ME 10% / TE 20%');
  });
});

describe('editablePrice', () => {
  const blueprint = (spreadJobs?: number): MaterialCostLine => ({
    typeID: 7,
    baseQuantity: 1,
    quantity: 1,
    ownedQuantity: 0,
    remainingQuantity: 1,
    unitPrice: 100,
    lineCost: 100,
    unpriced: false,
    acquisitionTier: { me: 0, te: 0, ...(spreadJobs ? { spreadJobs } : {}) },
  });

  it('edits a spread original at its full price, which the plan then spreads', () => {
    expect(editablePrice(blueprint(4), 100)).toBe(400);
  });

  it('edits anything else at the price shown', () => {
    expect(editablePrice(blueprint(), 100)).toBe(100);
  });
});

describe('buyingSaves', () => {
  const built = { lineCost: 1000, remainingQuantity: 10, unpriced: false };
  const advice = (verdict: 'build' | 'buy', buyUnitPrice: number) => ({
    method: 'manufacturing' as const,
    verdict,
    makeUnitPrice: 1,
    buyUnitPrice,
    savings: 999,
    me: 0,
    blueprintCost: 0,
  });

  it('is the built row total less what buying the same quantity costs', () => {
    expect(buyingSaves(built, advice('buy', 40))).toBe(600);
  });

  it('says nothing when buying would not be cheaper than the row as shown', () => {
    expect(buyingSaves(built, advice('buy', 100))).toBeNull();
    expect(buyingSaves(built, advice('buy', 150))).toBeNull();
    expect(buyingSaves(built, advice('buy', 99.99999999))).toBeNull();
  });

  it('says nothing when the verdict is to build, the line is unpriced or nothing is needed', () => {
    expect(buyingSaves(built, advice('build', 40))).toBeNull();
    expect(buyingSaves({ ...built, unpriced: true }, advice('buy', 40))).toBeNull();
    expect(buyingSaves({ ...built, remainingQuantity: 0 }, advice('buy', 40))).toBeNull();
    expect(buyingSaves(built, undefined)).toBeNull();
  });
});
