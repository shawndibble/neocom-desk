import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useCorpStockTargetsStore } from '@/features/corp/stockTargets';
import { useCharacterAccelerators } from '@/features/accelerator/useAccelerators';
import { useRouteSnapshot, type RouteSnapshotSignal } from '@/lib/useRouteSnapshot';
import {
  useSpExtractionMonitoringEnabled,
  useSpExtractionThresholdSp,
  useSpFarmCharacters,
  isSpFarmCharacter,
} from '@/features/character/spExtractionSettings';
import { useExtractionPrices } from '@/features/character/useExtractionPrices';
import { loadAllCalendarBoard, loadCalendarBoard } from '@/features/character/calendarBoardData';
import {
  loadAllContractsBoard,
  loadAllMailBoard,
  loadContractsBoard,
  loadIndustryBoard,
  loadMailBoard,
  loadMiningTaxBoard,
  loadMoonChunksBoard,
  loadAllMoonChunksBoard,
  loadAllStructuresBoard,
  loadAllPlanetaryBoard,
  loadPlanetaryBoard,
  loadPriceAlertsBoard,
  loadStructuresBoard,
} from '../../data/boardData';
import { IncursionsBoardSource } from '../../IncursionsBoardSource';
import type { IncursionsBoardData } from '../../data/incursionsBoard';
import { loadAllRattingWidget, loadRattingWidget } from './rattingLoader';
import { useFeedStore } from './feedStoreContext';
import { useFleetOps } from '@/features/fleets/fleetStore';
import { opState } from '@/engine/fleets/ops';
import { useActiveCorporationId } from '@/features/corp/owner';
import { useTypeNames } from '@/features/character/useTypeNames';
import {
  loadOrdersBoard,
  loadSkillsQueuePanel,
  loadTrainingAll,
  loadStockBoardFor,
  loadWalletPanel,
} from './loaders';
import {
  loadClonesWidget,
  loadJournalAllWidget,
  loadJournalPanel,
  loadWalletAllWidget,
  loadLocationWidget,
  loadLpWidget,
  loadMiningYieldWidget,
  loadNetWorthWidget,
  loadAllProfitWidget,
  loadProfitWidget,
  loadHaulingWidget,
  loadBelowMarketWidget,
  loadJumpTimersWidget,
  loadFactionWarfareWidget,
  loadMercenaryDensWidget,
  loadMilitaryCampaignsWidget,
  loadRouteSafetyWidget,
  loadKillsWidget,
  loadOmegaWidget,
  loadTradingProfitWidget,
  loadSurveyWidget,
  loadSovRaidsWidget,
} from './kindLoaders';
import {
  loadCorpAssetsAllFeed,
  loadCorpAssetsFeed,
  loadCorpMembersAllFeed,
  loadCorpRoleAuditAllFeed,
  loadCorpSrpAllFeed,
  loadCorpCustomsFeed,
  loadCorpJobsFeed,
  loadCorpKillsFeed,
  loadCorpKillmailsFeed,
  loadCorpKillmailsAllFeed,
  loadCorpMiningPricesFeed,
  loadCorpMembersFeed,
  loadCorpRoleAuditFeed,
  loadCorpMiningFeed,
  loadCorpSovereigntyFeed,
  loadCorpDeadlinesAllFeed,
  loadCorpWalletAllFeed,
  loadCorpJobsAllFeed,
  loadCorpKillsAllFeed,
  loadCorpCustomsAllFeed,
  loadCorpStarbasesAllFeed,
  loadCorpSovereigntyAllFeed,
  loadCorpContractsAllFeed,
  loadCorpOrdersAllFeed,
  loadCorpStarbasesFeed,
  loadCorpContractsFeed,
  loadCorpSrpFeed,
  loadCorpOrdersFeed,
  loadCorpWalletFeed,
  loadCorpSpendingFeed,
} from './corpFeeds';
import { MarketTrendSource } from './marketTrendSource';
import { useOverviewRefresh } from './refreshContext';
import type { FeedId, FeedMap } from './types';

type Load<T> = (characterId: number, signal: RouteSnapshotSignal) => Promise<T>;

export type FeedSource<K extends FeedId = FeedId> =
  | {
      type: 'snapshot';
      load: Load<FeedMap[K]>;
      cacheKey: string;
      accountWide: boolean;
    }
  | { type: 'hook'; Component: ComponentType };

function snapshot<K extends FeedId>(
  load: Load<FeedMap[K]>,
  cacheKey: string,
  { accountWide = false }: { accountWide?: boolean } = {}
): FeedSource<K> {
  return { type: 'snapshot', load, cacheKey, accountWide };
}

const ACCOUNT_WIDE = 0;

function useReportFeed<K extends FeedId>(
  feed: K,
  data: FeedMap[K] | null,
  error: boolean,
  loading: boolean
) {
  const store = useFeedStore();
  useEffect(() => {
    store.set(feed, { data, error, loading });
  }, [store, feed, data, error, loading]);
  useEffect(() => () => store.clear(feed), [store, feed]);
}

function SnapshotSource<K extends FeedId>({
  feed,
  source,
}: {
  feed: K;
  source: Extract<FeedSource<K>, { type: 'snapshot' }>;
}) {
  const { epoch } = useOverviewRefresh();
  const snapshotState = useRouteSnapshot(
    source.load,
    source.accountWide ? ACCOUNT_WIDE : undefined,
    { cacheKey: source.cacheKey }
  );
  const { refresh } = snapshotState;

  const seen = useRef(epoch);
  useEffect(() => {
    if (seen.current === epoch) return;
    seen.current = epoch;
    refresh();
  }, [epoch, refresh]);

  useReportFeed(feed, snapshotState.data, Boolean(snapshotState.error), snapshotState.loading);
  return null;
}

function IncursionsSource() {
  const { epoch } = useOverviewRefresh();
  const [data, setData] = useState<IncursionsBoardData | null>(null);
  useReportFeed(
    'incursions',
    data?.status === 'ready' ? data : null,
    data?.status === 'failed',
    data === null || data.status === 'loading'
  );
  return <IncursionsBoardSource refreshKey={epoch} onChange={setData} />;
}

function SpExtrasSource() {
  const enabled = useSpExtractionMonitoringEnabled((state) => state.value);
  const farm = useSpFarmCharacters((state) => state.value);
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  const monitoring =
    enabled && activeCharacterId !== null && isSpFarmCharacter(farm, activeCharacterId);
  const thresholdSp = useSpExtractionThresholdSp((state) => state.value);
  const hydrated = useHydratedStore(
    useSpExtractionMonitoringEnabled,
    useSpExtractionThresholdSp,
    useSpFarmCharacters
  );
  const price = useExtractionPrices();

  const { hubName, loaded, net } = price;
  const extras = useMemo(
    () => (hydrated ? { monitoring, thresholdSp, price: { hubName, loaded, net } } : null),
    [hydrated, monitoring, thresholdSp, hubName, loaded, net]
  );
  useReportFeed('spExtras', extras, false, extras === null);
  return null;
}

function AcceleratorSource() {
  const accelerators = useCharacterAccelerators();
  useReportFeed('accelerator', accelerators, false, false);
  return null;
}

function FleetOpsSource() {
  const ops = useFleetOps();
  const corporationId = useActiveCorporationId();
  const hullIds = useMemo(
    () =>
      (ops ?? [])
        .filter((op) => opState(op) === 'live')
        .flatMap((op) => op.fits.map((fit) => fit.shipTypeId)),
    [ops]
  );
  const hullNames = useTypeNames(hullIds);
  const data = useMemo(
    () => (ops ? { ops, corporationId, hullNames } : null),
    [ops, corporationId, hullNames]
  );
  useReportFeed('fleetOps', data, false, data === null);
  return null;
}

function CorpStockTargetsSource() {
  const value = useCorpStockTargetsStore((state) => state.value);
  const hydrated = useHydratedStore(useCorpStockTargetsStore);
  useReportFeed('corpStockTargets', hydrated ? value : null, false, !hydrated);
  return null;
}

// eslint-disable-next-line react-refresh/only-export-components
export const FEED_SOURCES: { readonly [K in FeedId]: FeedSource<K> } = {
  wallet: snapshot(loadWalletPanel, 'overview:wallet'),
  skills: snapshot(loadSkillsQueuePanel, 'overview:skill-queue'),
  trainingAll: snapshot(loadTrainingAll, 'overview:training-all', { accountWide: true }),
  orders: snapshot(loadOrdersBoard, 'overview:orders'),
  mining: snapshot(loadMiningTaxBoard, 'overview:mining-tax'),
  planetary: snapshot(loadPlanetaryBoard, 'overview:planetary'),
  planetaryAll: snapshot(loadAllPlanetaryBoard, 'overview:planetary-all', { accountWide: true }),
  industry: snapshot(loadIndustryBoard, 'overview:industry'),
  contracts: snapshot(loadContractsBoard, 'overview:contracts'),
  contractsAll: snapshot(loadAllContractsBoard, 'overview:contracts-all', { accountWide: true }),
  calendar: snapshot(loadCalendarBoard, 'overview:calendar-board'),
  calendarAll: snapshot(loadAllCalendarBoard, 'overview:calendar-board-all', { accountWide: true }),
  mail: snapshot(loadMailBoard, 'overview:mail'),
  mailAll: snapshot(loadAllMailBoard, 'overview:mail-all', { accountWide: true }),
  priceAlerts: snapshot(loadPriceAlertsBoard, 'overview:price-alerts'),
  stock: snapshot(loadStockBoardFor, 'overview:stock'),
  structures: snapshot(loadStructuresBoard, 'overview:structures'),
  moonChunks: snapshot(loadMoonChunksBoard, 'overview:moon-chunks'),
  structuresAll: snapshot(loadAllStructuresBoard, 'overview:structures-all', {
    accountWide: true,
  }),
  moonChunksAll: snapshot(loadAllMoonChunksBoard, 'overview:moon-chunks-all', {
    accountWide: true,
  }),
  incursions: { type: 'hook', Component: IncursionsSource },
  fleetOps: { type: 'hook', Component: FleetOpsSource },
  sovRaids: snapshot(loadSovRaidsWidget, 'overview:sov-raids'),
  spExtras: { type: 'hook', Component: SpExtrasSource },
  accelerator: { type: 'hook', Component: AcceleratorSource },
  journal: snapshot(loadJournalPanel, 'overview:journal'),
  walletAll: snapshot(loadWalletAllWidget, 'overview:wallet-all', { accountWide: true }),
  journalAll: snapshot(loadJournalAllWidget, 'overview:journal-all', { accountWide: true }),
  ratting: snapshot(loadRattingWidget, 'overview:ratting'),
  rattingAll: snapshot(loadAllRattingWidget, 'overview:ratting-all', { accountWide: true }),
  netWorth: snapshot(loadNetWorthWidget, 'overview:net-worth'),
  profit: snapshot(loadProfitWidget, 'overview:profit'),
  profitAll: snapshot(loadAllProfitWidget, 'overview:profit-all', { accountWide: true }),
  miningYield: snapshot(loadMiningYieldWidget, 'overview:mining-yield'),
  lp: snapshot(loadLpWidget, 'overview:lp'),
  survey: snapshot(loadSurveyWidget, 'overview:survey'),
  hauling: snapshot(loadHaulingWidget, 'overview:hauling'),
  belowMarket: snapshot(loadBelowMarketWidget, 'overview:below-market'),
  clones: snapshot(loadClonesWidget, 'overview:clones'),
  jumpTimers: snapshot(loadJumpTimersWidget, 'overview:jump-timers'),
  mercenaryDens: snapshot(loadMercenaryDensWidget, 'overview:mercenary-dens'),
  militaryCampaigns: snapshot(loadMilitaryCampaignsWidget, 'overview:military-campaigns'),
  factionWarfare: snapshot(loadFactionWarfareWidget, 'overview:faction-warfare'),
  location: snapshot(loadLocationWidget, 'overview:location'),
  routeSafety: snapshot(loadRouteSafetyWidget, 'overview:route-safety'),
  kills: snapshot(loadKillsWidget, 'overview:kills'),
  marketTrend: { type: 'hook', Component: MarketTrendSource },
  omega: snapshot(loadOmegaWidget, 'overview:omega', { accountWide: true }),
  tradingProfit: snapshot(loadTradingProfitWidget, 'overview:trading-profit', {
    accountWide: true,
  }),
  corpWallet: snapshot(loadCorpWalletFeed, 'corp:wallet'),
  corpSpending: snapshot(loadCorpSpendingFeed, 'corp:spending'),
  corpJobs: snapshot(loadCorpJobsFeed, 'corp:jobs'),
  corpCustoms: snapshot(loadCorpCustomsFeed, 'corp:customs'),
  corpAssets: snapshot(loadCorpAssetsFeed, 'corp:assets'),
  corpStockTargets: { type: 'hook', Component: CorpStockTargetsSource },
  corpRoleAudit: snapshot(loadCorpRoleAuditFeed, 'corp:roleAudit'),
  corpMembers: snapshot(loadCorpMembersFeed, 'corp:members'),
  corpMining: snapshot(loadCorpMiningFeed, 'corp:mining'),
  corpMiningPrices: snapshot(loadCorpMiningPricesFeed, 'corp:mining-prices'),
  corpStarbases: snapshot(loadCorpStarbasesFeed, 'corp:starbases'),
  corpSovereignty: snapshot(loadCorpSovereigntyFeed, 'corp:sovereignty'),
  corpDeadlinesAll: snapshot(loadCorpDeadlinesAllFeed, 'corp:deadlines-all', {
    accountWide: true,
  }),
  corpContracts: snapshot(loadCorpContractsFeed, 'corp:contracts'),
  corpOrders: snapshot(loadCorpOrdersFeed, 'corp:orders'),
  corpCustomsAll: snapshot(loadCorpCustomsAllFeed, 'corp:customs-all', { accountWide: true }),
  corpStarbasesAll: snapshot(loadCorpStarbasesAllFeed, 'corp:starbases-all', {
    accountWide: true,
  }),
  corpSovereigntyAll: snapshot(loadCorpSovereigntyAllFeed, 'corp:sovereignty-all', {
    accountWide: true,
  }),
  corpContractsAll: snapshot(loadCorpContractsAllFeed, 'corp:contracts-all', {
    accountWide: true,
  }),
  corpOrdersAll: snapshot(loadCorpOrdersAllFeed, 'corp:orders-all', { accountWide: true }),
  corpAssetsAll: snapshot(loadCorpAssetsAllFeed, 'corp:assets-all', { accountWide: true }),
  corpSrpAll: snapshot(loadCorpSrpAllFeed, 'corp:srp-all', { accountWide: true }),
  corpMembersAll: snapshot(loadCorpMembersAllFeed, 'corp:members-all', { accountWide: true }),
  corpRoleAuditAll: snapshot(loadCorpRoleAuditAllFeed, 'corp:role-audit-all', {
    accountWide: true,
  }),
  corpKills: snapshot(loadCorpKillsFeed, 'corp:kills'),
  corpKillmails: snapshot(loadCorpKillmailsFeed, 'corp:killmails'),
  corpWalletAll: snapshot(loadCorpWalletAllFeed, 'corp:wallet-all', { accountWide: true }),
  corpJobsAll: snapshot(loadCorpJobsAllFeed, 'corp:jobs-all', { accountWide: true }),
  corpKillsAll: snapshot(loadCorpKillsAllFeed, 'corp:kills-all', { accountWide: true }),
  corpKillmailsAll: snapshot(loadCorpKillmailsAllFeed, 'corp:killmails-all', {
    accountWide: true,
  }),
  corpSrp: snapshot(loadCorpSrpFeed, 'corp:srp'),
};

export function FeedSourceMount({ feed }: { feed: FeedId }) {
  const source = FEED_SOURCES[feed] as FeedSource;
  if (source.type === 'hook') return <source.Component />;
  return <SnapshotSource feed={feed} source={source} />;
}
