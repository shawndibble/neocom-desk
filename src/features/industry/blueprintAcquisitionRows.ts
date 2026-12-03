import type { BpcSearchRow } from '@/engine/contracts/bpcSearch';
import type { AcquisitionCommunitySource, MaterialSourcing } from '@/engine/industry/types';
import {
  isCurrentPick,
  type AcquisitionSourceRow,
  type CommunityTierRow,
  type ContractOfferRow,
  type InventTierRow,
  type LpOfferRow,
  type MarketSellRow,
  type OfferGroup,
  type OwnedTierRow,
} from './blueprintAcquisitionSources';

export type AcquisitionSource = AcquisitionSourceRow['kind'];
export type AcquisitionSourceGroup = 'yours' | 'contract' | 'market' | 'lp' | 'invent';
export type AcquisitionBlock = 'bundle' | 'barter' | 'unpriced';

export const ACQUISITION_SOURCE_GROUPS: readonly AcquisitionSourceGroup[] = [
  'yours',
  'contract',
  'market',
  'lp',
  'invent',
];

export interface AcquisitionRow {
  key: string;
  source: AcquisitionSource;
  row: AcquisitionSourceRow;
  original: boolean;
  me: number;
  te: number;
  runs: number | null;
  offers: number;
  price: number | null;
  perRun: number | null;
  planCost: number | null;
  pickable: boolean;
  blocked: AcquisitionBlock | null;
  startingBid: boolean;
  locationId: number | null;
  systemId: number | null;
  memberName: string | null;
  stale: boolean;
}

export interface AcquisitionRowsInput {
  owned: readonly OwnedTierRow[];
  community: readonly CommunityTierRow[];
  contracts: readonly OfferGroup<ContractOfferRow>[];
  market: readonly OfferGroup<MarketSellRow>[];
  lp: readonly LpOfferRow[];
  invent: readonly InventTierRow[];
}

export interface PlanRuns {
  neededRuns: number;
  ownedRuns: number;
}

export function communityTierRows(
  rows: readonly BpcSearchRow[],
  blueprintTypeID: number
): CommunityTierRow[] {
  return rows.flatMap((row): CommunityTierRow[] =>
    row.source === 'community' && row.typeId === blueprintTypeID
      ? [
          {
            kind: 'community',
            me: row.me,
            te: row.te,
            runs: row.runs === -1 ? null : row.runs,
            quantity: row.quantity,
            memberName: row.memberName,
            stale: row.stale,
            placeName: row.locationName,
            systemId: row.systemId,
          },
        ]
      : []
  );
}

function purchasesFor(capacityRuns: number, runs: PlanRuns | null): number {
  if (runs === null || !Number.isFinite(capacityRuns)) return 1;
  const shortfall = Math.max(1, runs.neededRuns - runs.ownedRuns);
  return Math.ceil(shortfall / capacityRuns);
}

const BASE = {
  original: false,
  runs: null,
  offers: 1,
  price: null,
  perRun: null,
  planCost: null,
  pickable: true,
  blocked: null,
  startingBid: false,
  locationId: null,
  systemId: null,
  memberName: null,
  stale: false,
} satisfies Omit<AcquisitionRow, 'key' | 'source' | 'row' | 'me' | 'te'>;

function ownedRow(row: OwnedTierRow, index: number): AcquisitionRow {
  return {
    ...BASE,
    key: `owned:${index}`,
    source: 'owned',
    row,
    me: row.me,
    te: row.te,
    original: row.runs === null,
    runs: row.runs,
    planCost: 0,
  };
}

function communityRow(row: CommunityTierRow, index: number): AcquisitionRow {
  return {
    ...BASE,
    key: `community:${index}`,
    source: 'community',
    row,
    me: row.me,
    te: row.te,
    original: row.runs === null,
    runs: row.runs,
    offers: row.quantity,
    planCost: 0,
    systemId: row.systemId,
    memberName: row.memberName,
    stale: row.stale,
  };
}

function contractRow(
  { row, count }: OfferGroup<ContractOfferRow>,
  index: number,
  runs: PlanRuns | null
): AcquisitionRow {
  const blocked = row.isMultiType ? 'bundle' : row.price <= 0 ? 'barter' : null;
  const capacity = row.runs === null ? Infinity : row.runs * row.quantity;
  return {
    ...BASE,
    key: `contract:${row.contractId}:${index}`,
    source: 'contract',
    row,
    me: row.me,
    te: row.te,
    original: row.runs === null,
    runs: row.runs,
    offers: count,
    price: blocked ? null : row.price,
    perRun: blocked ? null : row.iskPerRun,
    planCost: blocked ? null : row.price * purchasesFor(capacity, runs),
    pickable: row.pickable,
    blocked,
    startingBid: row.isStartingBid,
    locationId: row.locationId,
  };
}

function marketRow({ row, count }: OfferGroup<MarketSellRow>, index: number): AcquisitionRow {
  return {
    ...BASE,
    key: `market:${row.orderId}:${index}`,
    source: 'market',
    row,
    me: row.me,
    te: row.te,
    original: true,
    offers: count,
    price: row.price,
    planCost: row.price,
    locationId: row.locationId,
  };
}

function lpRow(row: LpOfferRow, index: number, runs: PlanRuns | null): AcquisitionRow {
  return {
    ...BASE,
    key: `lp:${row.corporationId}:${row.offerId}:${index}`,
    source: 'lp',
    row,
    me: row.me,
    te: row.te,
    runs: 1,
    price: row.pickable ? row.price : null,
    perRun: row.pickable ? row.price / row.quantity : null,
    planCost: row.pickable ? row.price * purchasesFor(row.quantity, runs) : null,
    pickable: row.pickable,
    blocked: row.pickable ? null : 'unpriced',
  };
}

function inventRow(row: InventTierRow, index: number, runs: PlanRuns | null): AcquisitionRow {
  const perRun = row.expectedCostPerRun;
  const planCost =
    perRun === null
      ? null
      : runs === null
        ? row.expectedCostPerCopy
        : perRun * Math.max(1, runs.neededRuns - runs.ownedRuns);
  return {
    ...BASE,
    key: `invent:${row.decryptor?.typeID ?? 'none'}:${index}`,
    source: 'invent',
    row,
    me: row.me,
    te: row.te,
    runs: row.runs,
    price: row.pickable ? row.expectedCostPerCopy : null,
    perRun,
    planCost,
    pickable: row.pickable,
    blocked: row.pickable ? null : 'unpriced',
  };
}

export function acquisitionRows(
  input: AcquisitionRowsInput,
  runs: PlanRuns | null
): AcquisitionRow[] {
  return [
    ...input.owned.map(ownedRow),
    ...input.community.map(communityRow),
    ...input.contracts.map((group, i) => contractRow(group, i, runs)),
    ...input.market.map(marketRow),
    ...input.lp.map((row, i) => lpRow(row, i, runs)),
    ...input.invent.map((row, i) => inventRow(row, i, runs)),
  ];
}

export function sourceGroupOf(source: AcquisitionSource): AcquisitionSourceGroup {
  return source === 'owned' || source === 'community' ? 'yours' : source;
}

export interface AcquisitionFilters {
  sources: ReadonlySet<AcquisitionSourceGroup>;
  type: 'all' | 'copy' | 'original';
  minMe: number;
  minTe: number;
  hideBlocked: boolean;
}

export interface SystemFilter {
  allowed: ReadonlySet<number>;
  systemOf: (row: AcquisitionRow) => number | null;
}

export function filterAcquisitionRows(
  rows: readonly AcquisitionRow[],
  filters: AcquisitionFilters,
  systems: SystemFilter | null = null
): AcquisitionRow[] {
  return rows.filter((row) => {
    if (!filters.sources.has(sourceGroupOf(row.source))) return false;
    if (filters.type === 'copy' && row.original) return false;
    if (filters.type === 'original' && !row.original) return false;
    if (row.me < filters.minMe || row.te < filters.minTe) return false;
    if (filters.hideBlocked && row.blocked !== null) return false;
    if (systems && row.source !== 'owned') {
      const systemId = systems.systemOf(row);
      if (systemId === null || !systems.allowed.has(systemId)) return false;
    }
    return true;
  });
}

const isYours = (row: AcquisitionRow) => row.source === 'owned' || row.source === 'community';

function best(
  rows: readonly AcquisitionRow[],
  compare: (a: AcquisitionRow, b: AcquisitionRow) => number
): AcquisitionRow | null {
  return rows.reduce<AcquisitionRow | null>(
    (a, b) => (a === null || compare(b, a) < 0 ? b : a),
    null
  );
}

const byCost = (a: AcquisitionRow, b: AcquisitionRow) => (a.planCost ?? 0) - (b.planCost ?? 0);

export interface QuickPicks {
  yours: AcquisitionRow | null;
  cheapest: AcquisitionRow | null;
  closest: AcquisitionRow | null;
  original: AcquisitionRow | null;
}

export function quickPicks(
  rows: readonly AcquisitionRow[],
  jumpsOf: (row: AcquisitionRow) => number | null
): QuickPicks {
  const usable = rows.filter((row) => row.pickable && row.planCost !== null);
  const buys = usable.filter((row) => !isYours(row));
  const yoursRank = (row: AcquisitionRow) => (row.source === 'owned' ? 0 : row.stale ? 2 : 1);
  const placed = buys.flatMap((row) => {
    const jumps = jumpsOf(row);
    return jumps === null ? [] : [{ row, jumps }];
  });
  const closest = placed.reduce<{ row: AcquisitionRow; jumps: number } | null>(
    (a, b) =>
      a === null || b.jumps < a.jumps || (b.jumps === a.jumps && byCost(b.row, a.row) < 0) ? b : a,
    null
  );
  return {
    yours: best(usable.filter(isYours), (a, b) => yoursRank(a) - yoursRank(b) || byCost(a, b)),
    cheapest: best(buys, byCost),
    closest: closest?.row ?? null,
    original: best(
      buys.filter((row) => row.original),
      (a, b) => b.me - a.me || b.te - a.te || byCost(a, b)
    ),
  };
}

export interface ResolvedTier {
  me: number;
  te: number;
  community?: AcquisitionCommunitySource;
  invented?: true;
}

export function autoPickRow(
  rows: readonly AcquisitionRow[],
  tier: ResolvedTier
): AcquisitionRow | null {
  const atTier = rows.filter((row) => row.pickable && row.me === tier.me && row.te === tier.te);
  const of = (source: AcquisitionSource) => atTier.filter((row) => row.source === source);
  if (tier.invented) return best(of('invent'), byCost);
  if (tier.community) {
    const community = of('community');
    return (
      community.find((row) => row.memberName === tier.community?.memberName) ?? community[0] ?? null
    );
  }
  return (
    of('owned')[0] ??
    best(
      atTier.filter((row) => row.planCost !== null),
      byCost
    )
  );
}

export function currentPickRow(
  rows: readonly AcquisitionRow[],
  sourcing: MaterialSourcing | undefined
): AcquisitionRow | null {
  return rows.find((row) => row.pickable && isCurrentPick(row.row, sourcing)) ?? null;
}
