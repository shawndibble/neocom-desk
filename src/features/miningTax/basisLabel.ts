import type { TFunction } from 'i18next';
import type { RefineBasis } from '@/engine/market/appraisal';
import type { PricesFrom } from '@/engine/miningTax/priceBasis';
import { shiftDate } from '@/engine/miningTax/yieldRange';

export interface ValueBasis {
  hubName: string;
  valueOn: RefineBasis;
  pricesFrom: PricesFrom;
  percent: number;
}

export function valueOnWord(t: TFunction, valueOn: RefineBasis): string {
  return t(`miningTax.overview.basis.${valueOn}`);
}

export function basisSummary(t: TFunction, { valueOn, pricesFrom }: ValueBasis): string {
  return t(`miningTax.overview.basis.summary.${pricesFrom}`, {
    orders: t(`miningTax.overview.basis.orders.${valueOn}`),
  });
}

export function basisPriceHint(
  t: TFunction,
  { hubName, valueOn, pricesFrom, percent }: ValueBasis,
  date: string,
  today: string
): string {
  const price = t('miningTax.overview.basis.hubSide', {
    hub: hubName,
    side: valueOnWord(t, valueOn),
  });
  const rated = percent < 100;
  if (pricesFrom === 'now') {
    return rated
      ? t('miningTax.overview.detail.priceBasisNowRatedHint', { percent, price, date })
      : t('miningTax.overview.detail.priceBasisNowHint', { price, date });
  }
  const hint = rated
    ? t('miningTax.overview.detail.priceBasisDayRatedHint', { percent, price, date })
    : t('miningTax.overview.detail.priceBasisDayHint', { price, date });
  return date >= shiftDate(today, -1)
    ? `${hint} ${t('miningTax.overview.detail.priceBasisUnpublishedHint')}`
    : hint;
}
