import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db';
import { resetHubStores } from '@/test/hubStores';
import { usePagePricePercents } from '@/features/market/pagePricePercents';
import { useVisibleOverviewColumns } from './overviewColumns';
import {
  LEGACY_BASIS_KEY,
  LEGACY_BUYBACK_KEY,
  OVERVIEW_PRICES_MIGRATED_KEY,
  migrateOverviewPricePrefs,
  useMiningPricesFrom,
  useMiningValueOn,
} from './overviewPricePrefs';

async function fresh() {
  await db.settings.clear();
  resetHubStores();
  useMiningValueOn.setState({ value: 'buy', hydrated: false });
  useMiningPricesFrom.setState({ value: 'mined', hydrated: false });
  useVisibleOverviewColumns.setState({ hydrated: false });
}

describe('migrateOverviewPricePrefs', () => {
  beforeEach(fresh);

  it('turns the stored four-way basis into Value on and Prices from', async () => {
    await db.settings.put({ key: LEGACY_BASIS_KEY, value: 'now-sell' });

    await migrateOverviewPricePrefs();

    expect(useMiningValueOn.getState().value).toBe('sell');
    expect(useMiningPricesFrom.getState().value).toBe('now');
    expect((await db.settings.get(OVERVIEW_PRICES_MIGRATED_KEY))?.value).toBe(true);
  });

  it('seeds the Mining price percent from a buyback rate the page had', async () => {
    await db.settings.put({ key: LEGACY_BUYBACK_KEY, value: 90 });

    await migrateOverviewPricePrefs();

    expect(usePagePricePercents.getState().value).toEqual({ mining: 90 });
  });

  it('leaves a Mining percent that is already set, and a buyback rate of 100', async () => {
    await usePagePricePercents.getState().setValue({ mining: 80 });
    await db.settings.put({ key: LEGACY_BUYBACK_KEY, value: 90 });
    await migrateOverviewPricePrefs();
    expect(usePagePricePercents.getState().value).toEqual({ mining: 80 });

    await fresh();
    await db.settings.put({ key: LEGACY_BUYBACK_KEY, value: 100 });
    await migrateOverviewPricePrefs();
    expect(usePagePricePercents.getState().value).toEqual({});
  });

  it('adds Refine +/- to a stored column list that shows Refined value', async () => {
    await useVisibleOverviewColumns.getState().setValue(['system', 'refineValue']);

    await migrateOverviewPricePrefs();

    expect(useVisibleOverviewColumns.getState().value).toEqual([
      'system',
      'refineValue',
      'refineDelta',
    ]);
  });

  it('runs once', async () => {
    await migrateOverviewPricePrefs();
    await db.settings.put({ key: LEGACY_BASIS_KEY, value: 'sell' });

    await migrateOverviewPricePrefs();

    expect(useMiningValueOn.getState().value).toBe('buy');
  });
});
