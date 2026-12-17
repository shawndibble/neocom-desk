import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { DAY_MS } from '@/lib/age';

const fetchCorpLosses = vi.hoisted(() => vi.fn());
vi.mock('@/lib/zkillboard', () => ({ fetchCorpLosses }));

import { LOSS_REFETCH_MS, readCorpLosses, syncCorpLosses } from './corpLossStore';

const NOW = Date.parse('2026-12-10T00:00:00Z');
const loss = (killmailId: number, ageDays: number) => ({
  killmailId,
  shipTypeId: 626,
  value: 1000,
  time: NOW - ageDays * DAY_MS,
});

beforeEach(async () => {
  fetchCorpLosses.mockReset();
  await db.corpLosses.clear();
  await db.settings.clear();
});

describe('syncCorpLosses', () => {
  it('stores losses and makes no call within the hour', async () => {
    fetchCorpLosses.mockResolvedValue({ ok: true, losses: [loss(1, 2)], reachesBack: true });
    await syncCorpLosses(98, NOW);
    await syncCorpLosses(98, NOW + LOSS_REFETCH_MS - 1);
    expect(fetchCorpLosses).toHaveBeenCalledTimes(1);
    expect(await readCorpLosses(98, 0)).toHaveLength(1);
  });

  it('tells the next fetch which killmails it already has', async () => {
    fetchCorpLosses.mockResolvedValue({ ok: true, losses: [loss(1, 2)], reachesBack: true });
    await syncCorpLosses(98, NOW);
    fetchCorpLosses.mockResolvedValue({ ok: true, losses: [loss(2, 1)], reachesBack: true });
    await syncCorpLosses(98, NOW + LOSS_REFETCH_MS);
    expect(fetchCorpLosses.mock.calls[1]?.[2]).toEqual(new Set([1]));
    expect(await readCorpLosses(98, 0)).toHaveLength(2);
  });

  it('prunes losses older than 120 days and keeps other corps apart', async () => {
    await db.corpLosses.bulkPut([
      { corporationId: 98, killmailId: 9, time: NOW - 130 * DAY_MS, hullTypeId: 1, value: 1 },
      { corporationId: 99, killmailId: 10, time: NOW - 130 * DAY_MS, hullTypeId: 1, value: 1 },
    ]);
    fetchCorpLosses.mockResolvedValue({ ok: true, losses: [], reachesBack: true });
    await syncCorpLosses(98, NOW);
    expect(await readCorpLosses(98, 0)).toHaveLength(0);
    expect(await readCorpLosses(99, 0)).toHaveLength(1);
  });

  it('throws and records nothing when zKillboard fails', async () => {
    fetchCorpLosses.mockResolvedValue({ ok: false, reason: 'rate-limited' });
    await expect(syncCorpLosses(98, NOW)).rejects.toThrow();
    fetchCorpLosses.mockResolvedValue({ ok: true, losses: [], reachesBack: true });
    await syncCorpLosses(98, NOW + 1);
    expect(fetchCorpLosses).toHaveBeenCalledTimes(2);
  });
});
