import type { KillmailEntry, KillmailNames } from './killmailFeed';
import type { SpendingRowWithPrevious } from '@/engine/corp/spendingBySource';
import type { CorpLoginHistory } from '@/engine/corp/loginHistory';
import type {
  Contract,
  CorporationCustomsOffice,
  CorporationIndustryJob,
  CorporationOrder,
} from '@/esi/endpoints';
import type { HubAggregate } from '@/market/fuzzwork';
import type { SovereigntyKind } from '@/engine/corp/sovereignty';
import type { MemberActivity, RosterDiff } from '@/engine/corp/members';
import type { ObservedRow } from '@/engine/corpTaxBook/types';
import type { RoleAuditData } from '@/features/corp/roleAudit';
import type { WalletDivision } from '@/features/corp/divisions';
import type { CorpAssetsSummary } from './corpAssetsSummary';
import type { NamedAssetLocation } from './assetLocationNames';
import type { PilotStats, ZkillFailureReason } from '@/lib/zkillboard';
import type { SrpClaim } from '@/features/corp/srpClaimTypes';
import type { CorpLabel } from '@/features/corp/corpTicker';
import type { MoonChunksBoardData, StructuresBoardData } from '../../data/boardData';

export type SrpClaimRow = Pick<
  SrpClaim,
  'killmailId' | 'state' | 'amount' | 'characterName' | 'hullTypeId' | 'solarSystemId' | 'filedAt'
>;

export interface CorpFeedBase {
  readable: boolean;
  needsReauth: boolean;
  fetchedAt: Date | null;
  fromCache: boolean;
  corporations?: ReadonlyMap<number, CorpLabel>;
  corporationOf?: ReadonlyMap<string, number>;
  partlyFailed?: boolean;
}

export interface CorpJournalLine {
  atMs: number;
  amount: number;
  refType: string;
  id?: number;
  balance?: number;
}

export interface CorpWalletFeed extends CorpFeedBase {
  divisions: WalletDivision[];
  journalDivision: number;
  journal: CorpJournalLine[] | null;
}

export interface CorpSpendingFeed extends CorpFeedBase {
  rows: SpendingRowWithPrevious[] | null;
}

export interface CorpJobsFeed extends CorpFeedBase {
  jobs: CorporationIndustryJob[];
  typeNames: ReadonlyMap<number, string>;
  installerNames: ReadonlyMap<number, string>;
}

export interface CorpCustomsFeed extends CorpFeedBase {
  offices: CorporationCustomsOffice[];
  typeNames: ReadonlyMap<number, string>;
  systemNames: ReadonlyMap<number, string>;
}

export interface CorpAssetsFeed extends CorpFeedBase {
  corporationId: number | null;
  summary: CorpAssetsSummary | null;
  truncated: boolean;
  locations?: NamedAssetLocation[];
}

export interface CorpRoleAuditFeed extends CorpFeedBase {
  audit: RoleAuditData | null;
}

export interface CorpMembersFeed extends CorpFeedBase {
  members: MemberActivity[];
  diff: RosterDiff | null;
  names: ReadonlyMap<number, string>;
  darkAfterDays: number;
  loadedAt: number;
  logins?: CorpLoginHistory[];
}

export interface CorpMiningFeed extends CorpFeedBase {
  rows: ObservedRow[];
  refineryCount: number;
  truncated: boolean;
  typeNames: ReadonlyMap<number, string>;
  minerNames: ReadonlyMap<number, string>;
}

export interface CorpMiningPricesFeed extends CorpFeedBase {
  unitPrices: ReadonlyMap<number, number> | null;
  hub: string | null;
  failed: boolean;
}

export interface CorpStarbaseRow {
  starbaseId: number;
  systemId: number;
  typeId: number;
  state: string;
  reinforcedUntilMs: number | null;
  unanchorsAtMs: number | null;
  bay: { fuelBlocks: number; strontium: number } | null;
  bayReadAtMs: number | null;
}

export interface CorpStarbasesFeed extends CorpFeedBase {
  starbases: CorpStarbaseRow[];
  typeNames: ReadonlyMap<number, string>;
  systemNames: ReadonlyMap<number, string>;
}

export interface CorpContractsFeed extends CorpFeedBase {
  contracts: Contract[];
  names: ReadonlyMap<number, string>;
}

export interface CorpOrdersFeed extends CorpFeedBase {
  orders: CorporationOrder[];
  typeNames: ReadonlyMap<number, string>;
  stationNames: ReadonlyMap<number, string>;
  stationPrices: ReadonlyMap<string, HubAggregate>;
  issuerNames: ReadonlyMap<number, string>;
}

export interface CorpKillmails extends KillmailNames {
  entries: KillmailEntry[];
  reachesBackTo: number | null;
}

export interface CorpKillsFeed extends CorpFeedBase {
  corporationId: number | null;
  stats: PilotStats | null;
  failed: ZkillFailureReason | null;
}

export interface CorpKillmailsFeed extends CorpFeedBase {
  corporationId: number | null;
  killmails: CorpKillmails | null;
  failed: ZkillFailureReason | null;
}

export interface CorpSrpFeed extends CorpFeedBase {
  enabled: boolean;
  canSetUp: boolean;
  claims: SrpClaimRow[];
  byCorporation?: ReadonlyMap<number, { enabled: boolean; canSetUp: boolean }>;
  typeNames: ReadonlyMap<number, string>;
  systemNames: ReadonlyMap<number, string>;
}

export interface SkyhookReagent {
  typeId: number;
  secured: number;
  unsecured: number;
}

export interface CorpSovereigntyRow {
  key: string;
  kind: SovereigntyKind;
  structureId: number;
  systemId: number | null;
  planetName: string | null;
  windowStartMs: number | null;
  windowEndMs: number | null;
  reagents: SkyhookReagent[] | null;
  state: string | null;
  hubBay: { amount: number; burningPerHour: number; updatedMs: number } | null;
}

export interface CorpSovereigntyFeed extends CorpFeedBase {
  rows: CorpSovereigntyRow[];
  systemNames: ReadonlyMap<number, string>;
  typeNames: ReadonlyMap<number, string>;
  prices: ReadonlyMap<number, number>;
  jumps: ReadonlyMap<number, number>;
}

export interface CorpDeadlinesSlice {
  corporationId: number;
  structures: StructuresBoardData | null;
  moonChunks: MoonChunksBoardData | null;
  jobs: CorpJobsFeed | null;
  starbases: CorpStarbasesFeed | null;
  sovereignty: CorpSovereigntyFeed | null;
  failed: boolean;
}

export interface CorpDeadlinesAllFeed {
  corporations: CorpDeadlinesSlice[];
  labels: ReadonlyMap<number, CorpLabel>;
}

export interface CorpAllFeed<F extends CorpFeedBase> {
  corporations: { corporationId: number; feed: F }[];
  labels: ReadonlyMap<number, CorpLabel>;
  partlyFailed: boolean;
}
