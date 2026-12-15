import { utcDay } from '@/engine/localDay';
import { eveClock } from '@/lib/eveTime';
import { getKind, WALLET_TRADE_ENDPOINTS } from '../kinds';
import { blank, statusOf, type Builder, type KindDef, type KindShape } from './builderKit';

const eveTime: Builder = (_feeds, { t, now }) => ({
  ...blank(null, {
    hasStaleData: false,
    loading: false,
    needsPermission: false,
    error: false,
    hasData: true,
    isEmpty: false,
  }),
  number: {
    value: eveClock(now),
    secondary: { text: utcDay(now) },
    tone: 'clear',
  },
  summary: t('overview.widgets.eveTime.summary', { time: eveClock(now) }),
});

const sovRaidsPending: Builder = (feeds) =>
  blank(
    '/travel/route',
    statusOf(feeds.sovRaids, { loading: !feeds.sovRaids?.error, hasData: false })
  );

export const KIND_SHAPES = {
  wallet: {
    feeds: ['wallet', 'journal'],
    allFeeds: ['walletAll', 'journalAll'],
    scope: 'account',
    bySettings: ({ show }) => ({
      feeds: ['wallet', 'journal'],
      allFeeds: show === 'flow' ? ['journalAll'] : ['walletAll', 'journalAll'],
      scope: 'account',
      endpoints: getKind('wallet')?.endpoints ?? [],
    }),
  },
  ratting: { feeds: ['ratting'], allFeeds: ['rattingAll'], scope: 'account' },
  mail: { feeds: ['mail'], allFeeds: ['mailAll'], scope: 'account' },
  orders: { feeds: ['orders', 'skills'], scope: 'account' },
  contracts: { feeds: ['contracts'], allFeeds: ['contractsAll'], scope: 'account' },
  miningTax: { feeds: ['mining'], scope: 'account' },
  stock: { feeds: ['stock'], scope: 'account' },
  priceWatch: { feeds: ['priceAlerts'], scope: 'account' },
  training: { feeds: ['skills', 'accelerator'], allFeeds: ['trainingAll'], scope: 'account' },
  sp: { feeds: ['skills', 'spExtras'], scope: 'character' },
  comingUp: { feeds: ['calendar'], allFeeds: ['calendarAll'], scope: 'account' },
  eveTime: { feeds: [], scope: 'character', build: eveTime },
  fleetOps: { feeds: ['fleetOps'], scope: 'character' },
  corpFleetOps: { feeds: ['fleetOps'], scope: 'character' },
  corpFleetRoles: { feeds: ['fleetOps'], scope: 'character' },
  industry: { feeds: ['industry'], scope: 'account' },
  planetary: { feeds: ['planetary'], allFeeds: ['planetaryAll'], scope: 'account' },
  mercenaryDens: { feeds: ['mercenaryDens'], scope: 'account' },
  factionWarfare: { feeds: ['factionWarfare'], scope: 'account' },
  militaryCampaigns: {
    feeds: ['militaryCampaigns'],
    scope: 'account',
    build: (feeds) => blank(null, statusOf(feeds.militaryCampaigns, { loading: true })),
    loadBuild: () => import('./militaryCampaignsModels').then((m) => m.militaryCampaigns),
  },
  structures: {
    feeds: ['structures', 'corpStarbases'],
    allFeeds: ['structuresAll', 'corpStarbasesAll'],
    scope: 'account',
  },
  moonChunks: { feeds: ['moonChunks'], allFeeds: ['moonChunksAll'], scope: 'account' },
  incursions: { feeds: ['incursions'], scope: 'account' },
  sovRaids: {
    feeds: ['sovRaids'],
    scope: 'character',
    build: sovRaidsPending,
    loadBuild: () => import('./sovRaidsModel').then((m) => m.sovRaids),
  },
  miningYield: { feeds: ['miningYield'], scope: 'account' },
  netWorth: { feeds: ['netWorth'], scope: 'account' },
  lp: { feeds: ['lp'], scope: 'character' },
  clones: { feeds: ['clones'], scope: 'character' },
  location: { feeds: ['location'], scope: 'character' },
  survey: { feeds: ['survey'], scope: 'character' },
  hauling: { feeds: ['hauling'], scope: 'character' },
  belowMarket: { feeds: ['belowMarket'], scope: 'character' },
  jumpTimers: { feeds: ['jumpTimers'], scope: 'character' },
  routeSafety: { feeds: ['routeSafety'], scope: 'account' },
  kills: { feeds: ['kills'], scope: 'account' },
  marketTrend: { feeds: ['marketTrend'], scope: 'character' },
  omega: { feeds: ['omega'], scope: 'account' },
  profit: {
    feeds: ['profit', 'tradingProfit'],
    allFeeds: ['profitAll', 'tradingProfit'],
    scope: 'account',
    bySettings: ({ profitSource }) =>
      profitSource === 'trading'
        ? {
            feeds: ['tradingProfit'],
            allFeeds: ['tradingProfit'],
            scope: 'account',
            endpoints: WALLET_TRADE_ENDPOINTS,
          }
        : profitSource === 'both'
          ? {
              feeds: ['profit', 'tradingProfit'],
              allFeeds: ['profitAll', 'tradingProfit'],
              scope: 'account',
              endpoints: WALLET_TRADE_ENDPOINTS,
            }
          : {
              feeds: ['profit'],
              allFeeds: ['profitAll'],
              scope: 'account',
              endpoints: [],
            },
  },
} as const satisfies Readonly<Record<string, KindShape | KindDef>>;

type Shapes = typeof KIND_SHAPES;

export type LazyKind = {
  [K in keyof Shapes]: Shapes[K] extends { build: Builder } ? never : K;
}[keyof Shapes];
