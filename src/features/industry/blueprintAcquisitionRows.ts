import { canAskToCopy } from '@/engine/communities/askToCopy';
import type { BpcSearchRow } from '@/engine/contracts/bpcSearch';
import type { AcquisitionCommunitySource, MaterialSourcing } from '@/engine/industry/types';
import {
  isCurrentPick,
  type AcquisitionSourceRow,
  type CommunityTierRow,
  type ContractOfferRow,
  type InventTierRow,
  type InventionPlanTierRow,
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
  coveredRuns: number | null;
}

export interface AcquisitionRowsInput {
  owned: readonly OwnedTierRow[];
  community: readonly CommunityTierRow[];
  contracts: readonly OfferGroup<ContractOfferRow>[];
  market: readonly OfferGroup<MarketSellRow>[];
  lp: readonly LpOfferRow[];
  invent: readonly InventTierRow[];
  inventionPlan?: readonly InventionPlanTierRow[];
}

export interface PlanRuns {
  neededRuns: number;
}

const tierKey = (me: number, te: number) => `${me}:${te}`;

function ownedRunsByTier(owned: readonly OwnedTierRow[]): ReadonlyMap<string, number> {
  const byTier = new Map<string, number>();
  for (const row of owned) {
    const key = tierKey(row.me, row.te);
    byTier.set(key, (byTier.get(key) ?? 0) + (row.runs === null ? Infinity : row.runs));
  }
  return byTier;
}

export function communityTierRows(
  rows: readonly BpcSearchRow[],
  blueprintTypeID: number,
  reactionFormulaTypeIds: ReadonlySet<number>
): CommunityTierRow[] {
  if (reactionFormulaTypeIds.has(blueprintTypeID)) return [];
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
            askable: canAskToCopy(row, reactionFormulaTypeIds) ? row : null,
          },
        ]
      : []
  );
}

interface TierRuns {
  neededRuns: number;
  ownedRuns: number;
}

function purchasesFor(capacityRuns: number, runs: TierRuns | null): number {
  if (runs === null || !Number.isFinite(capacityRuns)) return 1;
  const shortfall = Math.max(1, runs.neededRuns - runs.ownedRuns);
  return Math.ceil(shortfall / capacityRuns);
}

export function copiesToCover(
  owned: readonly OwnedTierRow[],
  row: { me: number; te: number; runs: number },
  plan: PlanRuns | null
): number {
  if (plan === null) return 1;
  const ownedRuns = ownedRunsByTier(owned).get(tierKey(row.me, row.te)) ?? 0;
  return purchasesFor(row.runs, { neededRuns: plan.neededRuns, ownedRuns });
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
  coveredRuns: null,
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
  runs: TierRuns | null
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

function lpRow(row: LpOfferRow, index: number, runs: TierRuns | null): AcquisitionRow {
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

function inventRow(row: InventTierRow, index: number, runs: TierRuns | null): AcquisitionRow {
  const perRun = row.expectedCostPerRun;
  const planCost =
    row.expectedCostPerCopy === null
      ? null
      : row.expectedCostPerCopy * purchasesFor(row.runs, runs);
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

function inventionPlanRow(row: InventionPlanTierRow, runs: TierRuns | null): AcquisitionRow {
  return {
    ...BASE,
    key: `inventionPlan:${row.planId}`,
    source: 'inventionPlan',
    row,
    me: row.me,
    te: row.te,
    runs: row.runs,
    price: row.price,
    perRun: row.perRun,
    planCost: row.price === null ? null : row.price * purchasesFor(row.runs, runs),
    pickable: row.pickable,
    blocked: row.pickable ? null : 'unpriced',
  };
}

export function acquisitionRows(
  input: AcquisitionRowsInput,
  plan: PlanRuns | null
): AcquisitionRow[] {
  const owned = ownedRunsByTier(input.owned);
  const ownedAt = (me: number, te: number) => owned.get(tierKey(me, te)) ?? 0;
  const at = (me: number, te: number): TierRuns | null =>
    plan === null ? null : { neededRuns: plan.neededRuns, ownedRuns: ownedAt(me, te) };
  const bought = [
    ...input.contracts.map((group, i) => contractRow(group, i, at(group.row.me, group.row.te))),
    ...input.market.map(marketRow),
    ...input.lp.map((row, i) => lpRow(row, i, at(row.me, row.te))),
    ...input.invent.map((row, i) => inventRow(row, i, at(row.me, row.te))),
  ];
  const ownedRows = input.owned.map((row, i) => {
    const base = ownedRow(row, i);
    const tierRuns = ownedAt(row.me, row.te);
    if (plan === null || tierRuns >= plan.neededRuns) return base;
    const topUp = best(
      bought.filter((b) => b.pickable && b.planCost !== null && b.me === row.me && b.te === row.te),
      byCost
    );
    return { ...base, coveredRuns: tierRuns, planCost: topUp?.planCost ?? null };
  });
  const planned = (input.inventionPlan ?? []).map((row) =>
    inventionPlanRow(row, at(row.me, row.te))
  );
  return [...ownedRows, ...planned, ...input.community.map(communityRow), ...bought];
}

const PLACELESS: ReadonlySet<AcquisitionSource> = new Set([
  'owned',
  'lp',
  'invent',
  'inventionPlan',
]);

export function hasPlace(row: AcquisitionRow): boolean {
  return !PLACELESS.has(row.source);
}

export function sourceGroupOf(source: AcquisitionSource): AcquisitionSourceGroup {
  return source === 'owned' || source === 'community' || source === 'inventionPlan'
    ? 'yours'
    : source;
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
    if (systems && hasPlace(row)) {
      const systemId = systems.systemOf(row);
      if (systemId === null || !systems.allowed.has(systemId)) return false;
    }
    return true;
  });
}

const isYours = (row: AcquisitionRow) => sourceGroupOf(row.source) === 'yours';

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
  const buys = usable.filter((row) => !isYours(row) && !row.startingBid);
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
  sourcing: MaterialSourcing | undefined,
  tier: ResolvedTier | null = null
): AcquisitionRow | null {
  const matches = rows.filter((row) => row.pickable && isCurrentPick(row.row, sourcing));
  const community = tier?.community;
  return (
    (community && matches.find((row) => row.memberName === community.memberName)) ??
    matches[0] ??
    null
  );
}
