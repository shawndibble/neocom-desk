import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { runHaulingScan } from './haulingData';
import { useHaulingHidden } from './haulingHidden';
import { scanHaulingLane } from './haulingScanRun';
import { TRADE_HUBS } from '@/market/hubs';

vi.mock('./haulingData', () => ({ runHaulingScan: vi.fn(), clearHaulingScanCache: vi.fn() }));
vi.mock('@/sde/loadMarketSde', () => ({
  loadMarketGroups: vi.fn(async () => []),
  loadMarketTypes: vi.fn(async () => []),
}));
vi.mock('@/sde/loadSde', () => ({
  loadTypes: vi.fn(async () => ({})),
  loadGroupCategories: vi.fn(async () => ({})),
}));

describe('scanHaulingLane', () => {
  beforeEach(async () => {
    await db.settings.clear();
    useHaulingHidden.setState({ value: [], hydrated: false });
  });

  it('leaves a stored hidden item out of the scan before any order book is picked', async () => {
    await db.settings.put({ key: 'haulingHiddenItems', value: [{ typeId: 2, name: 'B' }] });
    await scanHaulingLane(
      {
        from: TRADE_HUBS[0]!,
        to: TRADE_HUBS[1]!,
        mode: 'list',
        scope: 7,
        typeIds: () => [1, 2, 3],
      },
      new AbortController().signal,
      () => {}
    );
    expect(vi.mocked(runHaulingScan).mock.calls[0]![0].typeIds).toEqual([1, 3]);
  });
});
