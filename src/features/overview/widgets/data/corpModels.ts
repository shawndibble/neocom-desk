import type { EsiEndpointId } from '@/esi/registry';
import { byShow, type KindDef } from './builderKit';
import { acrossFeed } from './corpAcrossKit';
import { corpAssets, corpAssetsAcross } from './corpAssetsModels';
import { corpContracts } from './corpContractsModels';
import { corpOrders } from './corpOrdersModels';
import { corpDeadlines, corpJobs } from './corpClockModels';
import { corpSovereignty } from './corpSovereigntyModels';
import { corpStarbases } from './corpStarbaseModels';
import { corpCustomsOffices } from './corpCustomsModels';
import { corpRoleAudit } from './corpRoleAuditModels';
import { corpCashFlow, corpIncome, corpWallet } from './corpMoneyModels';
import { corpSpending } from './corpSpendingModels';
import { corpKills } from './corpOpsModels';
import { corpSrp } from './corpSrpModels';
import { corpInactive, corpMembers, corpMining } from './corpPeopleModels';

const CORP_WALLET_ENDPOINTS: readonly EsiEndpointId[] = [
  'getCorporationWallets',
  'getCorporationDivisions',
  'getCorporationWalletJournal',
];

export const CORP_DEFS: Readonly<Record<string, KindDef>> = {
  corpDeadlines: {
    feeds: ['structures', 'moonChunks', 'corpJobs', 'corpStarbases', 'corpSovereignty'],
    allFeeds: ['corpDeadlinesAll'],
    scope: 'account',
    build: corpDeadlines,
  },
  corpStarbases: {
    feeds: ['corpStarbases'],
    allFeeds: ['corpStarbasesAll'],
    scope: 'account',
    build: corpStarbases,
  },
  corpSovereignty: {
    feeds: ['corpSovereignty'],
    allFeeds: ['corpSovereigntyAll'],
    scope: 'account',
    build: corpSovereignty,
  },
  corpJobs: { feeds: ['corpJobs'], allFeeds: ['corpJobsAll'], scope: 'account', build: corpJobs },
  corpCustomsOffices: {
    feeds: ['corpCustoms'],
    allFeeds: ['corpCustomsAll'],
    scope: 'account',
    build: corpCustomsOffices,
  },
  corpRoleAudit: {
    feeds: ['corpRoleAudit'],
    allFeeds: ['corpRoleAuditAll'],
    scope: 'account',
    build: acrossFeed(corpRoleAudit, 'corpRoleAudit', 'corpRoleAuditAll'),
  },
  corpWallet: {
    feeds: ['corpWallet'],
    allFeeds: ['corpWalletAll'],
    scope: 'account',
    build: byShow(
      { divisions: corpWallet, flow: corpCashFlow, sources: corpIncome, spending: corpSpending },
      corpWallet
    ),
    bySettings: ({ show }) => ({
      feeds: show === 'spending' ? ['corpSpending'] : ['corpWallet'],
      scope: show === 'flow' || show === 'sources' || show === 'spending' ? 'character' : 'account',
      endpoints:
        show === 'spending'
          ? [...CORP_WALLET_ENDPOINTS, 'getCorporationWalletTransactions']
          : CORP_WALLET_ENDPOINTS,
    }),
  },
  corpMembers: {
    feeds: ['corpMembers'],
    allFeeds: ['corpMembersAll'],
    scope: 'account',
    build: acrossFeed(corpMembers, 'corpMembers', 'corpMembersAll'),
  },
  corpInactive: {
    feeds: ['corpMembers'],
    allFeeds: ['corpMembersAll'],
    scope: 'account',
    build: acrossFeed(corpInactive, 'corpMembers', 'corpMembersAll'),
  },
  corpMining: {
    feeds: ['corpMining'],
    chartFeeds: { feeds: ['corpMiningPrices'], sizes: ['S', 'M', 'L', 'F'] },
    scope: 'character',
    build: corpMining,
  },
  corpOrders: {
    feeds: ['corpOrders'],
    allFeeds: ['corpOrdersAll'],
    scope: 'account',
    build: corpOrders,
  },
  corpContracts: {
    feeds: ['corpContracts'],
    allFeeds: ['corpContractsAll'],
    scope: 'account',
    build: corpContracts,
  },
  corpAssets: {
    feeds: ['corpAssets', 'corpStockTargets'],
    allFeeds: ['corpAssetsAll', 'corpStockTargets'],
    scope: 'account',
    build: (feeds, ctx) => (ctx.scopeAll ? corpAssetsAcross(feeds, ctx) : corpAssets(feeds, ctx)),
  },
  corpKills: {
    feeds: ['corpKills'],
    allFeeds: ['corpKillsAll'],
    chartFeeds: {
      feeds: ['corpKillmails'],
      allFeeds: ['corpKillmailsAll'],
      sizes: ['M', 'L', 'F'],
    },
    scope: 'account',
    build: corpKills,
  },
  corpSrp: {
    feeds: ['corpSrp'],
    allFeeds: ['corpSrpAll'],
    scope: 'account',
    build: acrossFeed(corpSrp, 'corpSrp', 'corpSrpAll'),
  },
};
