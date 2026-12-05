import { describe, expect, it } from 'vitest';
import { buildRefineBreakdown } from '@/engine/market/refineBreakdown';
import { REFINE_BASES } from '@/engine/market/appraisal';
import { NO_CHARACTER_MODIFIERS } from '@/engine/industry/characterModifiers';
import { scaleValuation } from './buybackRate';
import { miningRowAppraisal, pricesOnBasis, type SidePriceSet } from './rowAppraisal';
import { valueMiningYield, type YieldReprocessingEntry } from './yieldValuation';
import type { OreLine } from './types';

const VELDSPAR = 1230;
const SCORDITE = 1228;
const NO_ORE = 99;
const TRITANIUM = 34;
const PYERITE = 35;

const reprocessing = new Map<number, YieldReprocessingEntry | undefined>([
  [VELDSPAR, { portionSize: 100, materials: [{ typeId: TRITANIUM, quantity: 400 }] }],
  [
    SCORDITE,
    {
      portionSize: 100,
      materials: [
        { typeId: TRITANIUM, quantity: 150 },
        { typeId: PYERITE, quantity: 90 },
      ],
    },
  ],
]);

const lines: OreLine[] = [
  { typeId: VELDSPAR, quantity: 12_345 },
  { typeId: SCORDITE, quantity: 6_071 },
  { typeId: NO_ORE, quantity: 500 },
];

const buy: SidePriceSet = {
  unitPrices: new Map([
    [VELDSPAR, 15],
    [SCORDITE, 13],
    [NO_ORE, 2],
  ]),
  materialPrices: { [TRITANIUM]: 3.9, [PYERITE]: 9.1 },
};
const sell: SidePriceSet = {
  unitPrices: new Map([
    [VELDSPAR, 17],
    [NO_ORE, 3],
  ]),
  materialPrices: { [TRITANIUM]: 4.4 },
};

const names = (typeId: number) => `#${typeId}`;
const refining = { stationRate: 0.6, taxRate: 0.05 };

describe('miningRowAppraisal', () => {
  it.each(REFINE_BASES)(
    'gives the refine breakdown the same total as the mining refined value on %s',
    (basis) => {
      const prices = pricesOnBasis(basis, buy, sell);
      const valuation = valueMiningYield(
        lines,
        prices.unitPrices,
        reprocessing,
        NO_CHARACTER_MODIFIERS,
        prices.materialPrices,
        { refining }
      );
      const appraisal = miningRowAppraisal({
        lines: valuation.lines,
        typeName: names,
        buy,
        sell,
        taxRate: refining.taxRate,
        pricePercent: 90,
      });

      const breakdown = buildRefineBreakdown({
        appraisal,
        pricePercent: 90,
        taxRate: refining.taxRate,
        basis,
      });
      const refinable = scaleValuation(valuation, 90).lines.filter((l) => l.refineDetail);
      expect(breakdown.total).toBeCloseTo(
        refinable.reduce((sum, line) => sum + line.refineValue, 0),
        4
      );
    }
  );

  it('keeps one item per ore line, in order, with both sides of the price', () => {
    const valuation = valueMiningYield(
      lines,
      buy.unitPrices,
      reprocessing,
      NO_CHARACTER_MODIFIERS,
      buy.materialPrices
    );
    const appraisal = miningRowAppraisal({
      lines: valuation.lines,
      typeName: names,
      buy,
      sell,
      taxRate: 0,
      pricePercent: 100,
    });

    expect(appraisal.items.map((i) => [i.typeId, i.quantity, i.buy, i.sell])).toEqual([
      [VELDSPAR, 12_345, 15, 17],
      [SCORDITE, 6_071, 13, null],
      [NO_ORE, 500, 2, 3],
    ]);
    expect(appraisal.items[2].refine).toBeUndefined();
    expect(appraisal.rows.map((r) => r.typeId)).toEqual([VELDSPAR, SCORDITE, NO_ORE]);
  });
});

describe('pricesOnBasis', () => {
  it('prices split at the midpoint only where both sides have a price', () => {
    const split = pricesOnBasis('split', buy, sell);

    expect([...split.unitPrices]).toEqual([
      [VELDSPAR, 16],
      [NO_ORE, 2.5],
    ]);
    expect(split.materialPrices).toEqual({ [TRITANIUM]: 4.15 });
  });

  it('passes one side through untouched', () => {
    expect(pricesOnBasis('buy', buy, sell)).toBe(buy);
    expect(pricesOnBasis('sell', buy, sell)).toBe(sell);
  });
});
