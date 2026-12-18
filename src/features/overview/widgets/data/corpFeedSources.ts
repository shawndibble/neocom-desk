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

function corpSource<M, T>(
  loadModule: () => Promise<M>,
  pick: (module: M) => () => Promise<T>,
  cacheKey: string,
  options: { accountWide: true }
): CorpSource<() => Promise<T>>;
function corpSource<M, T>(
  loadModule: () => Promise<M>,
  pick: (module: M) => (characterId: number) => Promise<T>,
  cacheKey: string
): CorpSource<(characterId: number) => Promise<T>>;
function corpSource<M, T>(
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
  corpWallet: corpSource(feedLoaders, (m) => m.loadCorpWallet, 'corp:wallet'),
  corpSpending: corpSource(spendingFeed, (m) => m.loadCorpSpendingRows, 'corp:spending'),
  corpJobs: corpSource(feedLoaders, (m) => m.loadCorpJobs, 'corp:jobs'),
  corpCustoms: corpSource(feedLoaders, (m) => m.loadCorpCustoms, 'corp:customs'),
  corpAssets: corpSource(feedLoaders, (m) => m.loadCorpAssets, 'corp:assets'),
  corpRoleAudit: corpSource(feedLoaders, (m) => m.loadCorpRoleAudit, 'corp:roleAudit'),
  corpMembers: corpSource(feedLoaders, (m) => m.loadCorpMembers, 'corp:members'),
  corpMining: corpSource(feedLoaders, (m) => m.loadCorpMining, 'corp:mining'),
  corpMiningPrices: corpSource(miningPrices, (m) => m.loadCorpMiningPrices, 'corp:mining-prices'),
  corpStarbases: corpSource(feedLoaders, (m) => m.loadCorpStarbases, 'corp:starbases'),
  corpSovereignty: corpSource(feedLoaders, (m) => m.loadCorpSovereignty, 'corp:sovereignty'),
  corpContracts: corpSource(feedLoaders, (m) => m.loadCorpContracts, 'corp:contracts'),
  corpOrders: corpSource(feedLoaders, (m) => m.loadCorpOrders, 'corp:orders'),
  corpKills: corpSource(killsLoaders, (m) => m.loadCorpKills, 'corp:kills'),
  corpKillmails: corpSource(killsLoaders, (m) => m.loadCorpKillmails, 'corp:killmails'),
  corpSrp: corpSource(feedLoaders, (m) => m.loadCorpSrp, 'corp:srp'),
  corpDeadlinesAll: corpSource(feedLoaders, (m) => m.loadCorpDeadlinesAll, 'corp:deadlines-all', {
    accountWide: true,
  }),
  corpCustomsAll: corpSource(feedLoaders, (m) => m.loadCorpCustomsAll, 'corp:customs-all', {
    accountWide: true,
  }),
  corpStarbasesAll: corpSource(feedLoaders, (m) => m.loadCorpStarbasesAll, 'corp:starbases-all', {
    accountWide: true,
  }),
  corpSovereigntyAll: corpSource(
    feedLoaders,
    (m) => m.loadCorpSovereigntyAll,
    'corp:sovereignty-all',
    { accountWide: true }
  ),
  corpContractsAll: corpSource(feedLoaders, (m) => m.loadCorpContractsAll, 'corp:contracts-all', {
    accountWide: true,
  }),
  corpOrdersAll: corpSource(feedLoaders, (m) => m.loadCorpOrdersAll, 'corp:orders-all', {
    accountWide: true,
  }),
  corpAssetsAll: corpSource(feedLoaders, (m) => m.loadCorpAssetsAll, 'corp:assets-all', {
    accountWide: true,
  }),
  corpSrpAll: corpSource(feedLoaders, (m) => m.loadCorpSrpAll, 'corp:srp-all', {
    accountWide: true,
  }),
  corpMembersAll: corpSource(feedLoaders, (m) => m.loadCorpMembersAll, 'corp:members-all', {
    accountWide: true,
  }),
  corpRoleAuditAll: corpSource(feedLoaders, (m) => m.loadCorpRoleAuditAll, 'corp:role-audit-all', {
    accountWide: true,
  }),
  corpWalletAll: corpSource(feedLoaders, (m) => m.loadCorpWalletAll, 'corp:wallet-all', {
    accountWide: true,
  }),
  corpJobsAll: corpSource(feedLoaders, (m) => m.loadCorpJobsAll, 'corp:jobs-all', {
    accountWide: true,
  }),
  corpKillsAll: corpSource(killsLoaders, (m) => m.loadCorpKillsAll, 'corp:kills-all', {
    accountWide: true,
  }),
  corpKillmailsAll: corpSource(killsLoaders, (m) => m.loadCorpKillmailsAll, 'corp:killmails-all', {
    accountWide: true,
  }),
};
