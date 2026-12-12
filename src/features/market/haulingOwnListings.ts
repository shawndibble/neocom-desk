import { buildSellLadder, estimateSale, type LadderLevel } from '@/engine/market/haulingMarket';
import type { MarketOrder } from '@/esi/endpoints';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import type { HaulingScanRow } from './haulingData';
import { loadAllCharactersOpenOrders, type OpenOrdersSnapshot } from './openOrdersData';

export type OwnListings = ReadonlyMap<string, readonly LadderLevel[]>;

const listingKey = (stationId: number, typeId: number) => `${stationId}:${typeId}`;

export function ownListingsOf({ entries }: OpenOrdersSnapshot): OwnListings {
  const byKey = new Map<string, MarketOrder[]>();
  for (const order of entries.flatMap((entry) => entry.orders)) {
    const key = listingKey(order.location_id, order.type_id);
    byKey.set(key, [...(byKey.get(key) ?? []), order]);
  }
  return new Map(
    [...byKey].flatMap(([key, orders]) => {
      const ladder = buildSellLadder(
        orders.map((o) => ({ ...o, is_buy_order: o.is_buy_order === true }))
      );
      return ladder.length > 0 ? [[key, ladder] as const] : [];
    })
  );
}

export function withOwnListing(row: HaulingScanRow, listings?: OwnListings): HaulingScanRow {
  if (row.mode !== 'list') return row;
  const ownLadder = listings?.get(listingKey(row.toHub.stationId, row.typeId));
  if (!ownLadder) return row;
  const { price, undercutPrice, ownPrice } = estimateSale({
    ladder: row.destLadder,
    dailyVolume: row.sale.dailyVolume,
    recentSalePrice: row.sale.recentSalePrice,
    ownLadder,
  })!;
  return {
    ...row,
    sale: { ...row.sale, price, undercutPrice, ownPrice },
    listed: {
      units: ownLadder.reduce((sum, level) => sum + level.units, 0),
      price: ownLadder[0]!.price,
      mixed: ownLadder.length > 1,
    },
  };
}

export const listedUnits = (row: HaulingScanRow | undefined) =>
  row?.mode === 'list' ? row.listed?.units : undefined;

const loadOwnListings = () => loadAllCharactersOpenOrders().then(ownListingsOf);

export function useOwnListings(): { listings: OwnListings | undefined; reload: () => void } {
  const { data, retry } = useAsyncLoad(loadOwnListings);
  return { listings: data, reload: retry };
}
