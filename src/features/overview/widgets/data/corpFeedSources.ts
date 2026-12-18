interface CorpSource<Load> {
  readonly type: 'snapshot';
  readonly load: Load;
  readonly cacheKey: string;
  readonly accountWide: boolean;
}

const feedLoaders = () => import('./corpFeedLoaders');
const killsLoaders = () => import('./corpKillsLoaders');
const spendingFeed = () => import('./corpSpendingFeed');
const miningPrices = () => import('./corpMiningPrices');

function declare<M, T>(
  loadModule: () => Promise<M>,
  pick: (module: M) => () => Promise<T>,
  cacheKey: string,
  options: { accountWide: true }
): CorpSource<() => Promise<T>>;
function declare<M, T>(
  loadModule: () => Promise<M>,
  pick: (module: M) => (characterId: number) => Promise<T>,
  cacheKey: string
): CorpSource<(characterId: number) => Promise<T>>;
function declare<M, T>(
  loadModule: () => Promise<M>,
  pick: (module: M) => (characterId: number) => Promise<T>,
  cacheKey: string,
  options?: { accountWide: true }
): CorpSource<(characterId: number) => Promise<T>> {
  const accountWide = options?.accountWide ?? false;
  return {
    type: 'snapshot',
    load: async (characterId) => {
      const read = pick(await loadModule());
      return accountWide ? (read as () => Promise<T>)() : read(characterId);
    },
    cacheKey,
    accountWide,
  };
}

export const CORP_FEED_SOURCES = {
  corpWallet: declare(feedLoaders, (m) => m.loadCorpWallet, 'corp:wallet'),
  corpSpending: declare(spendingFeed, (m) => m.loadCorpSpendingRows, 'corp:spending'),
  corpJobs: declare(feedLoaders, (m) => m.loadCorpJobs, 'corp:jobs'),
  corpCustoms: declare(feedLoaders, (m) => m.loadCorpCustoms, 'corp:customs'),
  corpAssets: declare(feedLoaders, (m) => m.loadCorpAssets, 'corp:assets'),
  corpRoleAudit: declare(feedLoaders, (m) => m.loadCorpRoleAudit, 'corp:roleAudit'),
  corpMembers: declare(feedLoaders, (m) => m.loadCorpMembers, 'corp:members'),
  corpMining: declare(feedLoaders, (m) => m.loadCorpMining, 'corp:mining'),
  corpMiningPrices: declare(miningPrices, (m) => m.loadCorpMiningPrices, 'corp:mining-prices'),
  corpStarbases: declare(feedLoaders, (m) => m.loadCorpStarbases, 'corp:starbases'),
  corpSovereignty: declare(feedLoaders, (m) => m.loadCorpSovereignty, 'corp:sovereignty'),
  corpContracts: declare(feedLoaders, (m) => m.loadCorpContracts, 'corp:contracts'),
  corpOrders: declare(feedLoaders, (m) => m.loadCorpOrders, 'corp:orders'),
  corpKills: declare(killsLoaders, (m) => m.loadCorpKills, 'corp:kills'),
  corpKillmails: declare(killsLoaders, (m) => m.loadCorpKillmails, 'corp:killmails'),
  corpSrp: declare(feedLoaders, (m) => m.loadCorpSrp, 'corp:srp'),
  corpDeadlinesAll: declare(feedLoaders, (m) => m.loadCorpDeadlinesAll, 'corp:deadlines-all', {
    accountWide: true,
  }),
  corpCustomsAll: declare(feedLoaders, (m) => m.loadCorpCustomsAll, 'corp:customs-all', {
    accountWide: true,
  }),
  corpStarbasesAll: declare(feedLoaders, (m) => m.loadCorpStarbasesAll, 'corp:starbases-all', {
    accountWide: true,
  }),
  corpSovereigntyAll: declare(
    feedLoaders,
    (m) => m.loadCorpSovereigntyAll,
    'corp:sovereignty-all',
    { accountWide: true }
  ),
  corpContractsAll: declare(feedLoaders, (m) => m.loadCorpContractsAll, 'corp:contracts-all', {
    accountWide: true,
  }),
  corpOrdersAll: declare(feedLoaders, (m) => m.loadCorpOrdersAll, 'corp:orders-all', {
    accountWide: true,
  }),
  corpAssetsAll: declare(feedLoaders, (m) => m.loadCorpAssetsAll, 'corp:assets-all', {
    accountWide: true,
  }),
  corpSrpAll: declare(feedLoaders, (m) => m.loadCorpSrpAll, 'corp:srp-all', {
    accountWide: true,
  }),
  corpMembersAll: declare(feedLoaders, (m) => m.loadCorpMembersAll, 'corp:members-all', {
    accountWide: true,
  }),
  corpRoleAuditAll: declare(feedLoaders, (m) => m.loadCorpRoleAuditAll, 'corp:role-audit-all', {
    accountWide: true,
  }),
  corpWalletAll: declare(feedLoaders, (m) => m.loadCorpWalletAll, 'corp:wallet-all', {
    accountWide: true,
  }),
  corpJobsAll: declare(feedLoaders, (m) => m.loadCorpJobsAll, 'corp:jobs-all', {
    accountWide: true,
  }),
  corpKillsAll: declare(killsLoaders, (m) => m.loadCorpKillsAll, 'corp:kills-all', {
    accountWide: true,
  }),
  corpKillmailsAll: declare(killsLoaders, (m) => m.loadCorpKillmailsAll, 'corp:killmails-all', {
    accountWide: true,
  }),
};
