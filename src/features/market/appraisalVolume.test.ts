import { describe, it, expect } from 'vitest';
import type { TFunction } from 'i18next';
import type { DemandAggregate } from '@/engine/market/haulingMarket';
import type { AppraisalRow } from '@/engine/market/appraisal';
import type { HaulingDemand } from './haulingDemand';
import { appraisalSoldPerDayColumn, soldPerDay } from './appraisalVolume';

const t = ((key: string, opts?: { region?: string }) =>
  opts?.region ? `${key}:${opts.region}` : key) as unknown as TFunction;

function traded(volume: number): DemandAggregate {
  return { volume, daysWithTrades: 1, orderSum: 1, recentSalePrice: 1, latestDay: null };
}

const demand: HaulingDemand = {
  asOf: '2026-12-01',
  lastSyncedAt: 1,
  types: new Map([
    [34, traded(37_200)],
    [35, traded(9)],
  ]),
};

const row = (typeId: number) => ({ typeId }) as AppraisalRow;

describe('soldPerDay', () => {
  it('is the 30-day region volume over 30', () => {
    expect(soldPerDay(demand, 34)).toBe(1240);
    expect(soldPerDay(demand, 35)).toBeCloseTo(0.3);
  });

  it('is 0 for a type with no trades in the window, unknown without the data', () => {
    expect(soldPerDay(demand, 99)).toBe(0);
    expect(soldPerDay(null, 34)).toBeNull();
  });
});

describe('appraisalSoldPerDayColumn', () => {
  const column = appraisalSoldPerDayColumn(t, demand, 'The Forge');

  it('reads 1,240 / 0.3 / 0, and the unknown mark without the data', () => {
    expect(column.render(row(34))).toBe('1,240');
    expect(column.render(row(35))).toBe('0.3');
    expect(column.render(row(99))).toBe('0');
    expect(appraisalSoldPerDayColumn(t, null, 'The Forge').render(row(34))).toBe('—');
  });

  it('names the hub region in the header tip and sorts by the rate', () => {
    expect(column.headerTooltip).toBe('market.appraisal.columnSoldPerDayHelp:The Forge');
    expect(column.sortValue?.(row(34))).toBe(1240);
    expect(column.sortValue?.(row(99))).toBe(0);
    expect(appraisalSoldPerDayColumn(t, null, 'The Forge').sortValue?.(row(34))).toBeUndefined();
  });
});
