import { describe, expect, it } from 'vitest';
import { REFINE_BASES } from '@/engine/market/appraisal';
import { buildRefineBreakdown } from '@/engine/market/refineBreakdown';
import { NO_CHARACTER_MODIFIERS } from '@/engine/industry/characterModifiers';
import { pricesOnBasis, type SidePriceSet } from '@/engine/miningTax/rowAppraisal';
import {
  valueMiningYield,
  type EntryValuation,
  type YieldReprocessingEntry,
} from '@/engine/miningTax/yieldValuation';
import {
  bestValueByDate,
  higherValue,
  rowRefineAppraisal,
  viewRow,
  widerRangeWithData,
  type MiningYieldViewRow,
} from './overviewView';
import type { MiningYieldRow, SourceValuation } from './yieldSnapshot';

const VELDSPAR = 1230;
const TRITANIUM = 34;
const lines = [{ typeId: VELDSPAR, quantity: 1_250 }];
const reprocessing = new Map<number, YieldReprocessingEntry | undefined>([
  [VELDSPAR, { portionSize: 100, materials: [{ typeId: TRITANIUM, quantity: 400 }] }],
]);
const refining = { stationRate: 0.5, taxRate: 0.04 };

function source(buy: SidePriceSet, sell: SidePriceSet): SourceValuation {
  const byValueOn = Object.fromEntries(
    REFINE_BASES.map((basis) => {
      const prices = pricesOnBasis(basis, buy, sell);
      return [
        basis,
        valueMiningYield(
          lines,
          prices.unitPrices,
          reprocessing,
          NO_CHARACTER_MODIFIERS,
          prices.materialPrices,
          { refining }
        ),
      ];
    })
  ) as Record<(typeof REFINE_BASES)[number], EntryValuation>;
  return { prices: { buy, sell }, byValueOn };
}

const mined = source(
  { unitPrices: new Map([[VELDSPAR, 10]]), materialPrices: { [TRITANIUM]: 4 } },
  { unitPrices: new Map([[VELDSPAR, 12]]), materialPrices: { [TRITANIUM]: 5 } }
);
const now = source(
  { unitPrices: new Map([[VELDSPAR, 20]]), materialPrices: { [TRITANIUM]: 1 } },
  { unitPrices: new Map([[VELDSPAR, 22]]), materialPrices: {} }
);
const row: MiningYieldRow = {
  characterId: 1,
  characterName: 'Pilot',
  entry: { characterId: 1, date: '2026-12-01', solarSystemId: 30002544, oreLines: lines },
  valuation: mined.byValueOn.buy,
  bySource: { mined, now },
};

describe('viewRow', () => {
  it('shows the chosen source and side at the page percent', () => {
    const view = viewRow(row, { valueOn: 'sell', pricesFrom: 'mined', percent: 50 });

    expect(view.valuation.rawValue).toBe(1_250 * 12 * 0.5);
    expect(view.buyValue).toBe(1_250 * 10 * 0.5);
    expect(view.sellValue).toBe(1_250 * 12 * 0.5);
    expect(view.materialUnitPrices.get(TRITANIUM)).toBe(2.5);
  });

  it('gives Refine +/- as refined minus ore value', () => {
    const view = viewRow(row, { valueOn: 'buy', pricesFrom: 'mined', percent: 100 });

    expect(view.refineDelta).toBeCloseTo(view.valuation.refineValue - view.valuation.rawValue);
  });

  it('gives no Refine +/- when a price is missing', () => {
    expect(viewRow(row, { valueOn: 'sell', pricesFrom: 'now', percent: 100 }).refineDelta).toBe(
      null
    );
  });
});

describe('rowRefineAppraisal', () => {
  it.each(REFINE_BASES)('totals to the row refined value on %s', (valueOn) => {
    const basis = { valueOn, pricesFrom: 'mined' as const, percent: 90 };
    const appraisal = rowRefineAppraisal(row, basis, (id) => `#${id}`, refining.taxRate);

    const breakdown = buildRefineBreakdown({
      appraisal,
      pricePercent: 90,
      taxRate: refining.taxRate,
      basis: valueOn,
    });
    expect(breakdown.total).toBeCloseTo(viewRow(row, basis).valuation.refineValue, 4);
  });
});

describe('bestValueByDate', () => {
  const day = (date: string, rawValue: number, refineValue: number) =>
    ({ entry: { date }, valuation: { rawValue, refineValue } }) as unknown as MiningYieldViewRow;

  it('takes the better of each day total, ore or refined', () => {
    const rows = [
      day('2026-12-01', 100, 150),
      day('2026-12-01', 100, 20),
      day('2026-12-02', 90, 60),
    ];

    expect([...bestValueByDate(rows, true)]).toEqual([
      ['2026-12-01', 200],
      ['2026-12-02', 90],
    ]);
  });

  it('counts only ore value with refining off', () => {
    expect(bestValueByDate([day('2026-12-01', 100, 150)], false).get('2026-12-01')).toBe(100);
  });
});

describe('widerRangeWithData', () => {
  const mined = (...dates: string[]) => dates.map((date) => ({ entry: { date } })) as never;

  it('names the narrowest longer range that reaches the newest entry', () => {
    expect(widerRangeWithData('7d', mined('2026-10-01', '2026-11-20'), '2026-12-05')).toBe('30d');
    expect(widerRangeWithData('today', mined('2026-12-01'), '2026-12-05')).toBe('7d');
    expect(widerRangeWithData('30d', mined('2026-06-01'), '2026-12-05')).toBe('1y');
  });

  it('gives nothing when no range reaches it', () => {
    expect(widerRangeWithData('1y', mined('2025-01-01'), '2026-12-05')).toBeNull();
    expect(widerRangeWithData('7d', mined(), '2026-12-05')).toBeNull();
  });

  it('ignores entries dated after today', () => {
    expect(widerRangeWithData('7d', mined('2026-12-09'), '2026-12-05')).toBeNull();
  });
});

describe('higherValue', () => {
  it('names the side worth more, and neither on a tie or an unpriced row', () => {
    expect(higherValue({ refineDelta: 1_200 }, true)).toBe('refined');
    expect(higherValue({ refineDelta: -3 }, true)).toBe('ore');
    expect(higherValue({ refineDelta: 0.4 }, true)).toBeNull();
    expect(higherValue({ refineDelta: null }, true)).toBeNull();
  });

  it('names neither when refining is off or could not load', () => {
    expect(higherValue({ refineDelta: -3 }, false)).toBeNull();
  });
});
