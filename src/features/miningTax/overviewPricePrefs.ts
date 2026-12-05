import { db } from '@/db';
import { REFINE_BASES, type RefineBasis } from '@/engine/market/appraisal';
import { isValidBuybackRate } from '@/engine/miningTax/buybackRate';
import {
  PRICE_BASES,
  PRICES_FROM,
  legacyBasisPair,
  type PriceBasis,
  type PricesFrom,
} from '@/engine/miningTax/priceBasis';
import { afterFirstPull } from '@/features/market/pageHubSeed';
import { setPricePercentFor, usePagePricePercents } from '@/features/market/pagePricePercents';
import { createLocalSetting } from '@/lib/useLocalSetting';
import { useVisibleOverviewColumns, withRefineDelta } from './overviewColumns';

export const LEGACY_BASIS_KEY = 'miningYieldPriceBasis';
export const LEGACY_BUYBACK_KEY = 'miningYieldBuybackRate';
export const OVERVIEW_PRICES_MIGRATED_KEY = 'miningYieldPricesMigrated';

export const useMiningValueOn = createLocalSetting<RefineBasis>({
  key: 'miningYieldValueOn',
  defaultValue: 'buy',
  parse: (raw) => (REFINE_BASES.includes(raw as RefineBasis) ? (raw as RefineBasis) : null),
});

export const useMiningPricesFrom = createLocalSetting<PricesFrom>({
  key: 'miningYieldPricesFrom',
  defaultValue: 'mined',
  parse: (raw) => (PRICES_FROM.includes(raw as PricesFrom) ? (raw as PricesFrom) : null),
});

let running: Promise<void> | null = null;

export function migrateOverviewPricePrefs(): Promise<void> {
  running ??= migrate().finally(() => {
    running = null;
  });
  return running;
}

async function migrate(): Promise<void> {
  if ((await db.settings.get(OVERVIEW_PRICES_MIGRATED_KEY)) !== undefined) return;
  const [basisRow, buybackRow] = await Promise.all([
    db.settings.get(LEGACY_BASIS_KEY),
    db.settings.get(LEGACY_BUYBACK_KEY),
  ]);
  const basis = basisRow?.value;
  if (PRICE_BASES.includes(basis as PriceBasis)) {
    const { valueOn, pricesFrom } = legacyBasisPair(basis as PriceBasis);
    await Promise.all([
      useMiningValueOn.getState().setValue(valueOn),
      useMiningPricesFrom.getState().setValue(pricesFrom),
    ]);
  }
  const rate = buybackRow?.value;
  if (typeof rate === 'number' && isValidBuybackRate(rate) && rate > 0 && rate < 100) {
    await afterFirstPull();
    await usePagePricePercents.getState().hydrate();
    if (!('mining' in usePagePricePercents.getState().value)) {
      await setPricePercentFor('mining', rate);
    }
  }
  const columns = useVisibleOverviewColumns.getState();
  await columns.hydrate();
  const stored = useVisibleOverviewColumns.getState().value;
  const upgraded = withRefineDelta(stored);
  if (upgraded !== stored) await columns.setValue(upgraded);
  await db.settings.put({ key: OVERVIEW_PRICES_MIGRATED_KEY, value: true });
}
