import {
  MINING_YIELD_RANGES,
  rangeStartDate,
  type MiningYieldRange,
} from '@/engine/miningTax/yieldRange';
import type { Appraisal, RefineBasis } from '@/engine/market/appraisal';
import { scaleUnitPrices, scaleValuation } from '@/engine/miningTax/buybackRate';
import type { PricesFrom } from '@/engine/miningTax/priceBasis';
import { miningRowAppraisal, pricesOnBasis } from '@/engine/miningTax/rowAppraisal';
import type { MiningYieldRow } from './yieldSnapshot';

export interface OverviewBasis {
  valueOn: RefineBasis;
  pricesFrom: PricesFrom;
  percent: number;
}

export interface MiningYieldViewRow extends MiningYieldRow {
  materialUnitPrices: ReadonlyMap<number, number>;
  buyValue: number;
  sellValue: number;
  refineDelta: number | null;
}

export function viewRow(
  row: MiningYieldRow,
  { valueOn, pricesFrom, percent }: OverviewBasis
): MiningYieldViewRow {
  const source = row.bySource[pricesFrom];
  const valuation = scaleValuation(source.byValueOn[valueOn], percent);
  const onBasis = pricesOnBasis(valueOn, source.prices.buy, source.prices.sell);
  return {
    ...row,
    valuation,
    materialUnitPrices: scaleUnitPrices(
      new Map(Object.entries(onBasis.materialPrices).map(([id, price]) => [Number(id), price])),
      percent
    ),
    buyValue: (source.byValueOn.buy.rawValue * percent) / 100,
    sellValue: (source.byValueOn.sell.rawValue * percent) / 100,
    refineDelta: valuation.pricedAll ? valuation.refineValue - valuation.rawValue : null,
  };
}

export function rowRefineAppraisal(
  row: MiningYieldRow,
  { valueOn, pricesFrom, percent }: OverviewBasis,
  typeName: (typeId: number) => string,
  taxRate: number
): Pick<Appraisal, 'rows' | 'items'> {
  const source = row.bySource[pricesFrom];
  return miningRowAppraisal({
    lines: source.byValueOn[valueOn].lines,
    typeName,
    buy: source.prices.buy,
    sell: source.prices.sell,
    taxRate,
    pricePercent: percent,
  });
}

export function bestValueByDate(
  rows: readonly Pick<MiningYieldViewRow, 'entry' | 'valuation'>[],
  refining: boolean
): Map<string, number> {
  const byDate = new Map<string, { raw: number; refined: number }>();
  for (const row of rows) {
    const day = byDate.get(row.entry.date) ?? { raw: 0, refined: 0 };
    day.raw += row.valuation.rawValue;
    day.refined += row.valuation.refineValue;
    byDate.set(row.entry.date, day);
  }
  return new Map(
    [...byDate].map(([date, day]) => [date, refining ? Math.max(day.raw, day.refined) : day.raw])
  );
}

export function widerRangeWithData(
  range: MiningYieldRange,
  newestDate: string | null,
  today: string
): MiningYieldRange | null {
  if (newestDate === null) return null;
  const wider = MINING_YIELD_RANGES.slice(0, MINING_YIELD_RANGES.indexOf(range)).reverse();
  return wider.find((candidate) => rangeStartDate(candidate, today) <= newestDate) ?? null;
}
