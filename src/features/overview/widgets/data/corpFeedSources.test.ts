import { describe, expect, it, vi } from 'vitest';
import { FEED_SOURCES } from './feedSources';
import type { FeedId } from './types';

const loaded = vi.hoisted(() => [] as string[]);

vi.mock('./corpFeedLoaders', () => {
  loaded.push('corpFeedLoaders');
  return {
    loadCorpWallet: vi.fn(),
    loadCorpJobs: vi.fn(),
    loadCorpCustoms: vi.fn(),
    loadCorpAssets: vi.fn(),
    loadCorpRoleAudit: vi.fn(),
    loadCorpMembers: vi.fn(),
    loadCorpMining: vi.fn(),
    loadCorpStarbases: vi.fn(),
    loadCorpContracts: vi.fn(),
    loadCorpOrders: vi.fn(),
    loadCorpSrp: vi.fn(),
    loadCorpSovereignty: vi.fn(),
    loadCorpDeadlinesAll: vi.fn(),
    loadCorpWalletAll: vi.fn(),
    loadCorpJobsAll: vi.fn(),
    loadCorpCustomsAll: vi.fn(),
    loadCorpStarbasesAll: vi.fn(),
    loadCorpSovereigntyAll: vi.fn(),
    loadCorpAssetsAll: vi.fn(),
    loadCorpSrpAll: vi.fn(),
    loadCorpMembersAll: vi.fn(),
    loadCorpRoleAuditAll: vi.fn(),
    loadCorpContractsAll: vi.fn(),
    loadCorpOrdersAll: vi.fn(),
    loadEveryCorp: vi.fn(),
  };
});

vi.mock('./corpKillsLoaders', () => {
  loaded.push('corpKillsLoaders');
  return {
    loadCorpKills: vi.fn(),
    loadCorpKillmails: vi.fn(),
    loadCorpKillsAll: vi.fn(),
    loadCorpKillmailsAll: vi.fn(),
  };
});

vi.mock('./corpSpendingFeed', () => {
  loaded.push('corpSpendingFeed');
  return { loadCorpSpendingRows: vi.fn() };
});

vi.mock('./corpMiningPrices', () => {
  loaded.push('corpMiningPrices');
  return { loadCorpMiningPrices: vi.fn() };
});

const LOADER_MODULES = {
  corpFeedLoaders: () => import('./corpFeedLoaders'),
  corpKillsLoaders: () => import('./corpKillsLoaders'),
  corpSpendingFeed: () => import('./corpSpendingFeed'),
  corpMiningPrices: () => import('./corpMiningPrices'),
} as const;

type LoaderModule = keyof typeof LOADER_MODULES;

const PER_CHARACTER: readonly (readonly [FeedId, string, LoaderModule, string])[] = [
  ['corpWallet', 'corp:wallet', 'corpFeedLoaders', 'loadCorpWallet'],
  ['corpSpending', 'corp:spending', 'corpSpendingFeed', 'loadCorpSpendingRows'],
  ['corpJobs', 'corp:jobs', 'corpFeedLoaders', 'loadCorpJobs'],
  ['corpCustoms', 'corp:customs', 'corpFeedLoaders', 'loadCorpCustoms'],
  ['corpAssets', 'corp:assets', 'corpFeedLoaders', 'loadCorpAssets'],
  ['corpRoleAudit', 'corp:roleAudit', 'corpFeedLoaders', 'loadCorpRoleAudit'],
  ['corpMembers', 'corp:members', 'corpFeedLoaders', 'loadCorpMembers'],
  ['corpMining', 'corp:mining', 'corpFeedLoaders', 'loadCorpMining'],
  ['corpMiningPrices', 'corp:mining-prices', 'corpMiningPrices', 'loadCorpMiningPrices'],
  ['corpStarbases', 'corp:starbases', 'corpFeedLoaders', 'loadCorpStarbases'],
  ['corpSovereignty', 'corp:sovereignty', 'corpFeedLoaders', 'loadCorpSovereignty'],
  ['corpContracts', 'corp:contracts', 'corpFeedLoaders', 'loadCorpContracts'],
  ['corpOrders', 'corp:orders', 'corpFeedLoaders', 'loadCorpOrders'],
  ['corpKills', 'corp:kills', 'corpKillsLoaders', 'loadCorpKills'],
  ['corpKillmails', 'corp:killmails', 'corpKillsLoaders', 'loadCorpKillmails'],
  ['corpSrp', 'corp:srp', 'corpFeedLoaders', 'loadCorpSrp'],
];

const ACCOUNT_WIDE: readonly (readonly [FeedId, string, LoaderModule, string])[] = [
  ['corpDeadlinesAll', 'corp:deadlines-all', 'corpFeedLoaders', 'loadCorpDeadlinesAll'],
  ['corpCustomsAll', 'corp:customs-all', 'corpFeedLoaders', 'loadCorpCustomsAll'],
  ['corpStarbasesAll', 'corp:starbases-all', 'corpFeedLoaders', 'loadCorpStarbasesAll'],
  ['corpSovereigntyAll', 'corp:sovereignty-all', 'corpFeedLoaders', 'loadCorpSovereigntyAll'],
  ['corpContractsAll', 'corp:contracts-all', 'corpFeedLoaders', 'loadCorpContractsAll'],
  ['corpOrdersAll', 'corp:orders-all', 'corpFeedLoaders', 'loadCorpOrdersAll'],
  ['corpAssetsAll', 'corp:assets-all', 'corpFeedLoaders', 'loadCorpAssetsAll'],
  ['corpSrpAll', 'corp:srp-all', 'corpFeedLoaders', 'loadCorpSrpAll'],
  ['corpMembersAll', 'corp:members-all', 'corpFeedLoaders', 'loadCorpMembersAll'],
  ['corpRoleAuditAll', 'corp:role-audit-all', 'corpFeedLoaders', 'loadCorpRoleAuditAll'],
  ['corpWalletAll', 'corp:wallet-all', 'corpFeedLoaders', 'loadCorpWalletAll'],
  ['corpJobsAll', 'corp:jobs-all', 'corpFeedLoaders', 'loadCorpJobsAll'],
  ['corpKillsAll', 'corp:kills-all', 'corpKillsLoaders', 'loadCorpKillsAll'],
  ['corpKillmailsAll', 'corp:killmails-all', 'corpKillsLoaders', 'loadCorpKillmailsAll'],
];

const SENTINEL = { sentinel: true };

async function exportOf(module: LoaderModule, name: string) {
  const exports = (await LOADER_MODULES[module]()) as unknown as Record<
    string,
    ReturnType<typeof vi.fn>
  >;
  return exports[name]!;
}

function snapshotSource(feed: FeedId) {
  const source = FEED_SOURCES[feed];
  if (source.type !== 'snapshot') throw new Error(`${feed} is not a snapshot source`);
  return source;
}

function readFeed(feed: FeedId, characterId: number): Promise<unknown> {
  const load = snapshotSource(feed).load as unknown as (
    characterId: number,
    signal: { cancelled: boolean }
  ) => Promise<unknown>;
  return load(characterId, { cancelled: false });
}

describe('corp feed sources', () => {
  it('loads no loader module until a feed is read', () => {
    expect(loaded).toEqual([]);
  });

  describe.each(PER_CHARACTER)('%s', (feed, cacheKey, module, name) => {
    it('keeps its cache key and reads one corporation', () => {
      expect(snapshotSource(feed)).toMatchObject({ cacheKey, accountWide: false });
    });

    it('calls its loader with the character id alone, and returns what it returns', async () => {
      const loader = await exportOf(module, name);
      loader.mockResolvedValue(SENTINEL);
      const result = await readFeed(feed, 7);
      expect(loader.mock.calls).toEqual([[7]]);
      expect(result).toBe(SENTINEL);
      loader.mockReset();
    });
  });

  describe.each(ACCOUNT_WIDE)('%s', (feed, cacheKey, module, name) => {
    it('keeps its cache key and reads every corporation', () => {
      expect(snapshotSource(feed)).toMatchObject({ cacheKey, accountWide: true });
    });

    it('calls its loader with no arguments, and returns what it returns', async () => {
      const loader = await exportOf(module, name);
      loader.mockResolvedValue(SENTINEL);
      const result = await readFeed(feed, 0);
      expect(loader.mock.calls).toEqual([[]]);
      expect(result).toBe(SENTINEL);
      loader.mockReset();
    });
  });
});
