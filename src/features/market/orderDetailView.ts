import type { JumpsAwayResult } from '@/engine/clone/jumpsAway';
import { salesTax } from '@/engine/industry/fees';
import { netPerUnitAt } from '@/engine/market/orderFloor';
import { raiseRoom, type RaiseRoom } from '@/engine/market/raiseRoom';
import { COMPARED_HUBS } from '@/market/hubs';
import type { ReprocessingType } from '@/sde/types';
import type { OpenOrdersPageSnapshot } from './openOrdersPageSnapshot';
import { ownOrderIdSet, type CharacterSkills, type OpenOrderRow } from './openOrdersModel';
import type { RegionCompetition, StructureCompetition } from './orderCompetition';
import type { OrderAdvice } from './orderAdvice';
import type { HubBuyPrice, ReprocessingInput } from './orderExits';
import type { PriceHistoryResult } from './priceHistory';
import { stationPriceKey } from './stationPriceKey';

export type OrderDetailSnapshot = Pick<
  OpenOrdersPageSnapshot,
  'npcStations' | 'stationsLoaded' | 'stationPrices' | 'skillsByCharacter' | 'openOrders'
>;

export type HubBids = Readonly<Record<string, number | null>>;

export interface RefineQuote {
  entry: ReprocessingType;
  materialPrices: Readonly<Record<number, number>>;
}

export interface OrderDetailCacheContents {
  regionBooks: ReadonlyMap<string, RegionCompetition>;
  regionBooksLoading: ReadonlySet<string>;
  structureBooks: ReadonlyMap<number, StructureCompetition>;
  jumps: ReadonlyMap<string, JumpsAwayResult>;
  refine: ReadonlyMap<string, RefineQuote>;
  hubBids: ReadonlyMap<number, HubBids>;
  hubBidsFailed: ReadonlySet<number>;
  history: ReadonlyMap<string, PriceHistoryResult>;
}

export interface RelistFees {
  salesTax: number;
  brokerFee: number;
}

export interface OrderDetailView {
  deep: RegionCompetition | null;
  loadingDeep: boolean;
  history: PriceHistoryResult | null;
  stationChecked: boolean;
  stationsLoaded: boolean;
  regionJumps: JumpsAwayResult | undefined;
  stationNameFor: (locationId: number) => string | null;
  structureMarket: StructureCompetition | null;
  reprocessing: ReprocessingInput | undefined;
  hubs: readonly HubBuyPrice[] | undefined;
  hubsFailed: boolean;
  relistFees: RelistFees | null;
  accountingLevel?: number;
  raise: RaiseRoom | null;
}

export function itemKey(regionId: number, typeId: number): string {
  return `${regionId}:${typeId}`;
}

export function jumpsKey(fromSystemId: number, toSystemId: number): string {
  return `${fromSystemId}:${toSystemId}`;
}

export function orderSystemId(
  row: OpenOrderRow,
  snapshot: OrderDetailSnapshot
): number | undefined {
  return snapshot.npcStations.get(row.locationId)?.systemId;
}

export function relistFees(
  row: OpenOrderRow,
  skills: CharacterSkills | undefined
): RelistFees | null {
  if (!skills || !row.floor || !row.costBasis) return null;
  const tax = salesTax(row.floor.relist, skills.accountingLevel, row.floor.feeDiscountFactor);
  return { salesTax: tax, brokerFee: row.floor.relist - row.costBasis.unitCost - tax };
}

export function keepPerUnit(row: OpenOrderRow, verdict: OrderAdvice['verdict']): number | null {
  if (row.isBuyOrder || !row.floor) return null;
  if (verdict?.kind === 'matchThem' && verdict.amount !== null) return verdict.amount;
  return netPerUnitAt(row.price, row.floor);
}

function raiseFor(
  row: OpenOrderRow,
  snapshot: OrderDetailSnapshot,
  deep: RegionCompetition | null
): RaiseRoom | null {
  if (row.isBuyOrder || row.stationName === null || row.station.beatsMe || !row.feeRates)
    return null;
  if (!deep || deep.truncated) return null;
  return raiseRoom(row, deep.competitors, ownOrderIdSet(snapshot.openOrders), row.feeRates);
}

export function assembleOrderDetailView(
  row: OpenOrderRow,
  snapshot: OrderDetailSnapshot,
  caches: OrderDetailCacheContents
): OrderDetailView {
  const item = itemKey(row.regionId, row.typeId);
  const mySystemId = orderSystemId(row, snapshot);
  const rival = row.deepUndercut?.byScope.region;
  const skills = snapshot.skillsByCharacter.get(row.characterId);
  const refine = caches.refine.get(stationPriceKey(row.locationId, row.typeId));
  const byHub = caches.hubBids.get(row.typeId);
  const routeTo = (systemId: number) =>
    mySystemId === undefined ? undefined : caches.jumps.get(jumpsKey(mySystemId, systemId));
  const deep = caches.regionBooks.get(item) ?? null;
  return {
    deep,
    loadingDeep: caches.regionBooksLoading.has(item),
    history: caches.history.get(item) ?? null,
    stationChecked: snapshot.stationPrices.has(stationPriceKey(row.locationId, row.typeId)),
    stationsLoaded: snapshot.stationsLoaded,
    regionJumps: rival ? routeTo(rival.systemId) : undefined,
    stationNameFor: (locationId) => snapshot.npcStations.get(locationId)?.name ?? null,
    structureMarket: caches.structureBooks.get(row.locationId) ?? null,
    reprocessing:
      refine && skills
        ? {
            entry: refine.entry,
            materialPrices: refine.materialPrices,
            modifiers: skills.modifiers,
          }
        : undefined,
    hubs: byHub
      ? COMPARED_HUBS.map((hub) => ({
          hubId: hub.id,
          systemName: hub.systemName,
          stationId: hub.stationId,
          buyMax: byHub[hub.id] ?? null,
          jumps: routeTo(hub.systemId),
        }))
      : undefined,
    hubsFailed: caches.hubBidsFailed.has(row.typeId),
    relistFees: relistFees(row, skills),
    accountingLevel: skills?.accountingLevel,
    raise: raiseFor(row, snapshot, deep),
  };
}
