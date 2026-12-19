import { describe, expect, it } from 'vitest';
import type { OreStack } from './oreDecision';
import type { BuyableOre } from './oreBuyPlan';
import { sourceMinerals, summarizeSourcing } from './mineralSourcing';

const TRIT = 34;
const PYER = 35;
const MORPH = 11399;

const veld: OreStack = {
  typeId: 1,
  units: 250,
  portionSize: 100,
  materials: [{ typeId: TRIT, quantity: 400 }],
  efficiency: 0.5,
  rawUnitPrice: 5,
};
const scordite: BuyableOre = {
  typeId: 2,
  portionSize: 100,
  materials: [
    { typeId: TRIT, quantity: 200 },
    { typeId: PYER, quantity: 100 },
  ],
  efficiency: 0.5,
  unitPrice: 3,
  unitVolume: 0.1,
};
const needs = { [TRIT]: 1000, [PYER]: 100, [MORPH]: 4 };
const source = (owned: OreStack[]) =>
  sourceMinerals({ needs, owned, ores: [scordite], ordering: 'cost' });

describe('sourceMinerals', () => {
  it('uses whole batches of owned ore first and buys only the rest', () => {
    const s = source([veld]);
    expect(s.owned).toEqual([{ typeId: 1, unitsUsed: 200, outputs: { [TRIT]: 400 } }]);
    expect(s.remaining).toEqual({ [TRIT]: 600, [PYER]: 100, [MORPH]: 4 });
    expect(s.route.purchases.map((p) => p.units)).toEqual([600]);
    expect(s.route.uncovered).toEqual([MORPH]);
  });

  it('does not use up ore that a later ore makes redundant', () => {
    const trit: OreStack = { ...veld, units: 1000, rawUnitPrice: 1 };
    const both: OreStack = {
      ...veld,
      typeId: 2,
      units: 200,
      rawUnitPrice: 50,
      materials: [
        { typeId: TRIT, quantity: 200 },
        { typeId: PYER, quantity: 100 },
      ],
    };
    const s = source([trit, both]);
    expect(s.owned.map((o) => [o.typeId, o.unitsUsed])).toEqual([
      [1, 400],
      [2, 200],
    ]);
  });

  it('splits each mineral into own ore, bought ore, bought as mineral and spare', () => {
    const [trit, pyer, morph] = source([veld]).coverage;
    expect(trit).toEqual({
      typeId: TRIT,
      need: 1000,
      own: 400,
      bought: 600,
      asMineral: 0,
      spare: 0,
      ownSpare: 0,
    });
    expect(pyer).toEqual({
      typeId: PYER,
      need: 100,
      own: 0,
      bought: 100,
      asMineral: 0,
      spare: 200,
      ownSpare: 0,
    });
    expect(morph).toEqual({
      typeId: MORPH,
      need: 4,
      own: 0,
      bought: 0,
      asMineral: 4,
      spare: 0,
      ownSpare: 0,
    });
  });

  it('buys nothing when owned ore covers everything', () => {
    const s = sourceMinerals({
      needs: { [TRIT]: 300 },
      owned: [veld],
      ores: [scordite],
      ordering: 'cost',
    });
    expect(s.remaining).toEqual({});
    expect(s.route.purchases).toEqual([]);
    expect(s.coverage[0]).toMatchObject({ own: 300, spare: 100, ownSpare: 100 });
  });
});

describe('summarizeSourcing', () => {
  const base = {
    mineralCost: { [TRIT]: 6, [PYER]: 10, [MORPH]: 1000 },
    mineralSellNow: { [TRIT]: 5, [PYER]: 8 },
    mineralVolume: { [TRIT]: 0.01, [PYER]: 0.01, [MORPH]: 0.01 },
    oreCost: (p: { units: number }) => p.units * 3,
    reprocessingTaxRate: 0,
  };

  it('prices both ways of buying only what owned ore leaves short', () => {
    const r = summarizeSourcing({ ...base, sourcing: source([veld]) });
    expect(r.minerals.spend).toBe(3600 + 1000 + 4000);
    expect(r.minerals.volume).toBeCloseTo(7.04);
    expect(r.ore.spend).toBe(1800 + 4000);
    expect(r.ore.volume).toBeCloseTo(60.04);
    expect(r.spareValue).toBe(1600);
    expect(r.saving).toBe(8600 - (5800 - 1600));
    expect(r.ownValue).toBe(2400);
  });

  it('lists what each way buys, uncovered minerals included', () => {
    const r = summarizeSourcing({ ...base, sourcing: source([veld]) });
    expect(r.ore.lines.map((l) => [l.typeId, l.units, l.cost])).toEqual([
      [2, 600, 1800],
      [MORPH, 4, 4000],
    ]);
    expect(r.minerals.lines.map((l) => [l.typeId, l.units])).toEqual([
      [TRIT, 600],
      [PYER, 100],
      [MORPH, 4],
    ]);
  });

  it('covers from bought minerals instead of bought ore', () => {
    const [trit, pyer] = summarizeSourcing({ ...base, sourcing: source([veld]) }).minerals.coverage;
    expect(trit).toMatchObject({ own: 400, bought: 0, asMineral: 600, spare: 0 });
    expect(pyer).toMatchObject({ own: 0, bought: 0, asMineral: 100, spare: 0 });
  });

  it('adds the reprocessing tax on owned and bought ore', () => {
    const r = summarizeSourcing({ ...base, sourcing: source([veld]), reprocessingTaxRate: 0.1 });
    expect(r.minerals.spend).toBe(8600 + 200);
    expect(r.ore.spend).toBe(5800 + 200 + 540);
  });

  it('has no total for a way of buying that includes an unpriced mineral', () => {
    const r = summarizeSourcing({
      ...base,
      mineralCost: { [TRIT]: 6, [PYER]: 10 },
      sourcing: source([]),
    });
    expect(r.minerals.spend).toBeNull();
    expect(r.ore.spend).toBeNull();
    expect(r.saving).toBeNull();
  });
});
