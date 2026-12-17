import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { DAY_MS } from '@/lib/age';

const journalLoad = vi.fn();
const txnLoad = vi.fn();
vi.mock('./wallet', () => ({
  loadCorporationWalletJournal: (...a: unknown[]) => journalLoad(...a),
  loadCorporationWalletTransactions: (...a: unknown[]) => txnLoad(...a),
}));
vi.mock('@/features/corp/srpOfficerClient', () => ({ readAllSrpClaims: async () => [] }));
vi.mock('@/features/travel/routeKillsData', () => ({
  loadTypeGroups: async () => (id: number) => (id === 1 ? 1136 : undefined),
  loadGroupCategory: async () => () => 4,
}));

import { corpArchiveKey, loadAllCorpSpending, loadCorpSpending } from './walletSpending';

const NOW = Date.now();
const iso = (daysAgo: number) => `${new Date(NOW - daysAgo * DAY_MS).toISOString().slice(0, 19)}Z`;
const result = <T>(data: T[], at = NOW) => ({
  cached: { data, fetchedAt: new Date(at), fromCache: false, truncated: false },
  needsReauth: false,
});
const buy = (id: number, daysAgo: number) => ({
  transaction_id: id,
  date: iso(daysAgo),
  location_id: 1,
  type_id: 1,
  unit_price: 100,
  quantity: 1,
  client_id: 2,
  is_buy: true,
  journal_ref_id: id,
});

beforeEach(async () => {
  await db.walletJournalArchive.clear();
  await db.walletTransactionArchive.clear();
  await db.walletArchiveCoverage.clear();
  journalLoad.mockReset();
  txnLoad.mockReset();
});

describe('loadCorpSpending', () => {
  it('keeps days ESI no longer returns and keys the archive by corporation and division', async () => {
    journalLoad.mockResolvedValue(result([]));
    txnLoad.mockResolvedValueOnce(result([buy(1, 3), buy(2, 20)]));
    await loadCorpSpending(1, 99, 1, NOW);
    txnLoad.mockResolvedValueOnce(result([buy(3, 1)], NOW + 1000));
    const second = await loadCorpSpending(1, 99, 1, NOW);
    expect(second.rows).toEqual([{ kind: 'fuel', amount: 300, share: 1, previous: null }]);
    expect(
      await db.walletTransactionArchive.where('characterId').equals(corpArchiveKey(99, 1)).count()
    ).toBe(3);
    expect(
      await db.walletTransactionArchive.where('characterId').equals(corpArchiveKey(99, 2)).count()
    ).toBe(0);
  });
});

describe('loadAllCorpSpending', () => {
  it('sums every division and keeps the change off while any archive is short', async () => {
    journalLoad.mockResolvedValue(result([]));
    txnLoad.mockImplementation(async (_c: number, _o: number, division: number) =>
      result(division === 1 ? [buy(1, 3)] : [buy(2, 2)])
    );
    const all = await loadAllCorpSpending(1, 99, [1, 2], NOW);
    expect(all.rows).toEqual([{ kind: 'fuel', amount: 200, share: 1, previous: null }]);
    expect(all.fetchedAt).not.toBeNull();
    expect(txnLoad).toHaveBeenCalledTimes(2);
  });

  it('is unfetched when a division has no data', async () => {
    journalLoad.mockResolvedValue(result([]));
    txnLoad.mockImplementation(async (_c: number, _o: number, division: number) =>
      division === 1 ? result([buy(1, 3)]) : { cached: null, needsReauth: false }
    );
    expect((await loadAllCorpSpending(1, 99, [1, 2], NOW)).fetchedAt).toBeNull();
  });
});
