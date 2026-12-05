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
import { priceMap } from '@/engine/miningTax/oreLines';
import { atPercent } from '@/features/market/pagePricePercents';
import { iskGains } from '@/lib/signedIsk';

export interface OverviewBasis {
  valueOn: RefineBasis;
  pricesFrom: PricesFrom;
  percent: number;
}

export interface ValueBasis extends OverviewBasis {
  hubName: string;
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
    materialUnitPrices: scaleUnitPrices(priceMap(onBasis.materialPrices), percent),
    buyValue: atPercent(source.byValueOn.buy.rawValue, percent),
    sellValue: atPercent(source.byValueOn.sell.rawValue, percent),
    refineDelta: valuation.pricedAll ? valuation.refineValue - valuation.rawValue : null,
  };
}

export type HigherValue = 'ore' | 'refined';

export function higherValue(
  row: Pick<MiningYieldViewRow, 'refineDelta'>,
  refining: boolean
): HigherValue | null {
  if (!refining || row.refineDelta === null) return null;
  if (iskGains(row.refineDelta, 0)) return 'refined';
  return iskGains(-row.refineDelta, 0) ? 'ore' : null;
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
  rows: readonly Pick<MiningYieldRow, 'entry'>[],
  today: string
): MiningYieldRange | null {
  let newestDate: string | null = null;
  for (const { entry } of rows) {
    if (entry.date <= today && (newestDate === null || entry.date > newestDate)) {
      newestDate = entry.date;
    }
  }
  if (newestDate === null) return null;
  const wider = MINING_YIELD_RANGES.slice(0, MINING_YIELD_RANGES.indexOf(range)).reverse();
  return wider.find((candidate) => rangeStartDate(candidate, today) <= newestDate) ?? null;
}
