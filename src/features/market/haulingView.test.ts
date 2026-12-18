import { describe, expect, it } from 'vitest';
import {
  filterHaulingRows,
  filterScanRows,
  formatDaysToSell,
  toViewRows,
  withCandidateDemand,
} from './haulingView';
import { planTrip } from '@/engine/market/haulingPlan';
import type { HaulingScanRow, InstantHaulingScanRow, ListHaulingScanRow } from './haulingData';
import { TRADE_HUBS } from '@/market/hubs';

const FEES = {
  accountingLevel: 5,
  brokerRelationsLevel: 4,
  standing: { factionStanding: 0, corpStanding: 0 },
};
const FEES_AT = () => FEES;
const JITA = TRADE_HUBS[0]!;
const AMARR = TRADE_HUBS[1]!;

function scanRow(
  over: Partial<ListHaulingScanRow> & { typeId: number },
  sale: Partial<ListHaulingScanRow['sale']> = {}
): ListHaulingScanRow {
  return {
    mode: 'list',
    fromHub: JITA,
    toHub: AMARR,
    destBuyLadder: [],
    name: `Item ${over.typeId}`,
    groupId: null,
    categoryId: null,
    unitVolumeM3: 1,
    buyLadder: [{ price: 100, units: 10_000, orders: 3 }],
    destLadder: [{ price: 200, units: 50, orders: 3 }],
    demand: { dailyVolume: 10, daysWithTrades: 25, recentSalePrice: 150, demand: 'most-days' },
    sale: {
      price: 150,
      lowestAsk: 200,
      undercutPrice: 199,
      recentSalePrice: 150,
      unitsAhead: 0,
      dailyVolume: 10,
      daysToSell: 1,
      demandCapUnits: 70,
      ...sale,
    },
    ...over,
  } as ListHaulingScanRow;
}

function instantRow(over: Partial<InstantHaulingScanRow> & { typeId: number }): HaulingScanRow {
  return {
    mode: 'instant',
    fromHub: JITA,
    toHub: AMARR,
    name: `Item ${over.typeId}`,
    groupId: null,
    categoryId: null,
    unitVolumeM3: 2,
    buyLadder: [
      { price: 100, units: 10, orders: 1 },
      { price: 105, units: 20, orders: 2 },
    ],
    destLadder: [{ price: 200, units: 50, orders: 3 }],
    destBuyLadder: [
      { price: 115, units: 5, orders: 1 },
      { price: 110, units: 12, orders: 2 },
      { price: 108, units: 100, orders: 3 },
    ],
    ...over,
  };
}

describe('toViewRows', () => {
  it('reports the margin after fees on the suggested load, and its flags', () => {
    const [row] = toViewRows([scanRow({ typeId: 1 })], FEES_AT);
    const revenue = 70 * 150;
    const profit = revenue - revenue * 0.03375 - revenue * 0.018 - 7000;
    expect(row!.marginPct).toBeCloseTo((profit / 7000) * 100);
    expect(row!.profitPerUnit).toBeCloseTo(profit / 70);
    expect(row!.flags).toEqual([]);
  });

  it("prices each row at its own destination hub's fees", () => {
    const good = { ...FEES, standing: { factionStanding: 10, corpStanding: 10 } };
    const feesAt = (hub: { id: string }) => (hub.id === 'rens' ? good : FEES);
    const [home, away] = toViewRows(
      [scanRow({ typeId: 1 }), scanRow({ typeId: 2, toHub: TRADE_HUBS[3]! })],
      feesAt
    );
    expect(home!.fees).toBe(FEES);
    expect(away!.fees).toBe(good);
    expect(away!.candidate.fees).toBe(good);
    expect(away!.marginPct).toBeGreaterThan(home!.marginPct);
  });

  it('carries a low-margin flag when the margin is under the floor', () => {
    const [row] = toViewRows([scanRow({ typeId: 1 }, { price: 103 })], FEES_AT);
    expect(row!.flags).toContain('low-margin');
  });
});

describe('filterHaulingRows', () => {
  const rows = toViewRows(
    [
      scanRow({ typeId: 1 }, { daysToSell: 3 }),
      scanRow({ typeId: 2 }, { daysToSell: 30 }),
      scanRow({ typeId: 3 }, { price: 102, daysToSell: 2 }),
    ],
    FEES_AT
  );

  it('hides the slow and the thin-margin, and counts each', () => {
    const { shown, hidden } = filterHaulingRows(rows, {
      maxDays: 14,
      minMarginPct: 3,
      steadyOnly: false,
      maxUnitPrice: null,
    });
    expect(shown.map((r) => r.typeId)).toEqual([1]);
    expect(hidden).toEqual({ tooDear: 0, thin: 0, slow: 1, lowMargin: 1 });
  });

  it('shows everything when the days limit is off and the margin floor is zero', () => {
    const { shown, hidden } = filterHaulingRows(rows, {
      maxDays: null,
      minMarginPct: -100,
      steadyOnly: false,
      maxUnitPrice: null,
    });
    expect(shown).toHaveLength(3);
    expect(hidden).toEqual({ tooDear: 0, thin: 0, slow: 0, lowMargin: 0 });
  });

  it('sorts best margin first', () => {
    const { shown } = filterHaulingRows(rows, {
      maxDays: null,
      minMarginPct: -100,
      steadyOnly: false,
      maxUnitPrice: null,
    });
    const margins = shown.map((r) => r.marginPct);
    expect(margins).toEqual([...margins].sort((a, b) => b - a));
  });

  it('hides rarely-selling rows when asked for steady demand only', () => {
    const thin = scanRow({ typeId: 9 });
    thin.demand = { ...thin.demand, demand: 'rarely' };
    const all = toViewRows([scanRow({ typeId: 1 }), thin], FEES_AT);
    const { shown, hidden } = filterHaulingRows(all, {
      maxDays: null,
      minMarginPct: -100,
      steadyOnly: true,
      maxUnitPrice: null,
    });
    expect(shown.map((r) => r.typeId)).toEqual([1]);
    expect(hidden.thin).toBe(1);
  });

  it('hides a row whose origin buy price is above the max price per item, and counts it', () => {
    const dear = scanRow({ typeId: 7, buyLadder: [{ price: 5_000, units: 100, orders: 1 }] });
    const thinDear = scanRow({ typeId: 8, buyLadder: [{ price: 5_000, units: 100, orders: 1 }] });
    thinDear.demand = { ...thinDear.demand, demand: 'rarely' };
    const all = toViewRows([scanRow({ typeId: 1 }), dear, thinDear], FEES_AT);
    const { shown, hidden } = filterHaulingRows(all, {
      maxDays: null,
      minMarginPct: -100,
      steadyOnly: true,
      maxUnitPrice: 1_000,
    });
    expect(shown.map((r) => r.typeId)).toEqual([1]);
    expect(hidden).toEqual({ tooDear: 2, thin: 0, slow: 0, lowMargin: 0 });
  });

  it('binds the plan too: only origin levels at or under the max price are bought', () => {
    const laddered = scanRow(
      {
        typeId: 5,
        buyLadder: [
          { price: 100, units: 10, orders: 1 },
          { price: 300, units: 1_000, orders: 1 },
        ],
        destLadder: [{ price: 2_000, units: 50, orders: 3 }],
      },
      { price: 1_500, demandCapUnits: 500 }
    );
    const [uncapped] = toViewRows([laddered], FEES_AT);
    expect(uncapped!.suggestedUnits).toBeGreaterThan(10);
    const {
      shown: [row],
    } = filterHaulingRows([uncapped!], {
      maxDays: null,
      minMarginPct: -100,
      steadyOnly: false,
      maxUnitPrice: 200,
    });
    expect(row!.candidate.buyLadder).toEqual([{ price: 100, units: 10, orders: 1 }]);
    expect(row!.suggestedUnits).toBe(10);
    const plan = planTrip({
      candidates: [row!.candidate],
      holds: null,
      budgetIsk: null,
      fees: FEES,
      overrides: new Map(),
    });
    expect(plan.lines[0]).toMatchObject({ typeId: 5, quantity: 10 });
  });

  it('keeps a row priced exactly at the max price, and applies to an instant sale too', () => {
    const atCap = scanRow({ typeId: 1 });
    const instant = instantRow({ typeId: 2, buyLadder: [{ price: 101, units: 10, orders: 1 }] });
    const { shown, hidden } = filterHaulingRows(toViewRows([atCap, instant], FEES_AT), {
      maxDays: null,
      minMarginPct: -100,
      steadyOnly: false,
      maxUnitPrice: 100,
    });
    expect(shown.map((r) => r.typeId)).toEqual([1]);
    expect(hidden.tooDear).toBe(1);
  });
});

describe('suggested units', () => {
  it('stops at what is profitable to buy, the same cap the plan applies', () => {
    const [row] = toViewRows(
      [
        scanRow({
          typeId: 1,
          buyLadder: [
            { price: 100, units: 10, orders: 1 },
            { price: 900, units: 500, orders: 1 },
          ],
        }),
      ],
      FEES_AT
    );
    expect(row!.suggestedUnits).toBe(10);
    expect(row!.candidate.demandCapUnits).toBe(70);
  });
});

describe('ISK/m³', () => {
  it('is the profit per unit over the unit volume, in both modes', () => {
    const [listed] = toViewRows([scanRow({ typeId: 1, unitVolumeM3: 4 })], FEES_AT);
    expect(listed!.iskPerM3).toBeCloseTo(listed!.profitPerUnit / 4);
    const [instant] = toViewRows([instantRow({ typeId: 2 })], FEES_AT);
    expect(instant!.iskPerM3).toBeCloseTo(instant!.profitPerUnit / 2);
  });
});

describe('selling into buy orders', () => {
  it('works the load to the profitable depth of both books, after sales tax only', () => {
    const [row] = toViewRows([instantRow({ typeId: 1 })], FEES_AT);
    const profit = 1125 - 1125 * 0.03375 - 1000;
    expect(row!.suggestedUnits).toBe(10);
    expect(row!.marginPct).toBeCloseTo((profit / 1000) * 100);
    expect(row!.profitPerUnit).toBeCloseTo(profit / 10);
    expect(row!.candidate.demandCapUnits).toBeNull();
  });

  it('shows the realised buy-order price, not an Expected Sell Price', () => {
    const [row] = toViewRows([instantRow({ typeId: 1 })], FEES_AT);
    expect(row!.price).toBeCloseTo(1125 / 10);
    const [listed] = toViewRows([scanRow({ typeId: 2 })], FEES_AT);
    expect(listed!.price).toBe(150);
  });

  it('never hides an instant row as thin or slow, only on margin', () => {
    const rows = toViewRows(
      [instantRow({ typeId: 1 }), instantRow({ typeId: 2, destBuyLadder: [] })],
      FEES_AT
    );
    const { shown, hidden } = filterHaulingRows(rows, {
      maxDays: 1,
      minMarginPct: 3,
      steadyOnly: true,
      maxUnitPrice: null,
    });
    expect(shown.map((r) => r.typeId)).toEqual([1]);
    expect(hidden).toEqual({ tooDear: 0, thin: 0, slow: 0, lowMargin: 1 });
  });
});

describe('formatDaysToSell', () => {
  it('is whole days, at least one, and capped', () => {
    expect(formatDaysToSell(0.2)).toBe('1');
    expect(formatDaysToSell(6.6)).toBe('7');
    expect(formatDaysToSell(400)).toBe('99+');
  });
});

describe('withCandidateDemand', () => {
  it('keeps the lane row when the plan used all of its demand', () => {
    const [row] = toViewRows([scanRow({ typeId: 1 })], FEES_AT);
    expect(withCandidateDemand(row, row!.candidate)).toBe(row);
  });

  it('shows only the demand an earlier hub left when the plan trimmed it', () => {
    const [row] = toViewRows([scanRow({ typeId: 1 })], FEES_AT);
    const trimmed = withCandidateDemand(row, { ...row!.candidate, demandCapUnits: 20 })!;
    expect(trimmed.mode === 'list' && trimmed.sale.demandCapUnits).toBe(20);
    expect(trimmed.suggestedUnits).toBeLessThanOrEqual(20);
  });

  it('is nothing without a lane row', () => {
    const [row] = toViewRows([scanRow({ typeId: 1 })], FEES_AT);
    expect(withCandidateDemand(undefined, row!.candidate)).toBeUndefined();
  });
});

describe('filterHaulingRows with hidden items', () => {
  it('drops a hidden item without counting it as filtered', () => {
    const rows = toViewRows([scanRow({ typeId: 1 }), scanRow({ typeId: 2 })], FEES_AT);
    const result = filterHaulingRows(rows, {
      maxDays: null,
      minMarginPct: 0,
      steadyOnly: false,
      maxUnitPrice: null,
      hiddenIds: new Set([1]),
    });
    expect(result.shown.map((r) => r.typeId)).toEqual([2]);
    expect(result.hidden).toEqual({ tooDear: 0, thin: 0, slow: 0, lowMargin: 0 });
  });
});

describe('filterScanRows', () => {
  const scanRows = [
    scanRow({ typeId: 1 }, { daysToSell: 3 }),
    scanRow({ typeId: 2 }, { daysToSell: 30 }),
    scanRow({ typeId: 3 }, { price: 102, daysToSell: 2 }),
  ];
  const filters = { maxDays: 14, minMarginPct: 3, steadyOnly: false, maxUnitPrice: null };

  it('is the view rows of a scan, filtered and ranked', () => {
    const result = filterScanRows(scanRows, FEES_AT, undefined, filters);
    expect(result).toEqual(filterHaulingRows(toViewRows(scanRows, FEES_AT), filters));
    expect(result.shown.map((r) => r.typeId)).toEqual([1]);
    expect(result.hidden).toEqual({ tooDear: 0, thin: 0, slow: 1, lowMargin: 1 });
  });

  it('ranks the shown rows best margin first', () => {
    const { shown } = filterScanRows(scanRows, FEES_AT, undefined, {
      ...filters,
      maxDays: null,
      minMarginPct: -100,
    });
    expect(shown).toHaveLength(3);
    const margins = shown.map((r) => r.marginPct);
    expect(margins).toEqual([...margins].sort((a, b) => b - a));
  });

  it("prices a row against the pilot's own listing at its destination", () => {
    const own = [{ price: 190, units: 5, orders: 1 }];
    const listings = new Map([[`${AMARR.stationId}:1`, own]]);
    const [row] = filterScanRows(scanRows, FEES_AT, listings, filters).shown;
    expect(row!.mode === 'list' && row!.listed).toEqual({ units: 5, price: 190, mixed: false });
  });
});
