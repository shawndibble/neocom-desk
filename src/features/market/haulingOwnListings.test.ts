import { describe, expect, it } from 'vitest';
import type { MarketOrder } from '@/esi/endpoints';
import type { HaulingScanRow } from './haulingData';
import { ownListingsOf, withOwnListing } from './haulingOwnListings';

const STATION = 60003760;

const order = (over: Partial<MarketOrder> = {}) =>
  ({
    type_id: 34,
    location_id: STATION,
    price: 100,
    volume_remain: 10,
    ...over,
  }) as MarketOrder;

const snapshot = (...perCharacter: MarketOrder[][]) => ({
  entries: perCharacter.map((orders, i) => ({
    characterId: i,
    characterName: `Pilot ${i}`,
    orders,
    fetchedAt: 0,
    fromCache: false,
    needsReauth: false,
  })),
  skipped: [],
});

const row = {
  mode: 'list',
  typeId: 34,
  toHub: { stationId: STATION },
  destLadder: [{ price: 100, units: 10, orders: 1 }],
  sale: {
    dailyVolume: 5,
    recentSalePrice: 500,
    price: 99.99,
    unitsAhead: 3,
    daysToSell: 2,
    demandCapUnits: 7,
  },
} as unknown as HaulingScanRow;

const listedOn = (...perCharacter: MarketOrder[][]) => {
  const marked = withOwnListing(row, ownListingsOf(snapshot(...perCharacter)));
  return marked.mode === 'list' ? marked.listed : undefined;
};

describe('own listings on a hauling row', () => {
  it('sums every Character at the destination station', () => {
    expect(listedOn([order()], [order({ price: 90, volume_remain: 5 })])).toEqual({
      units: 15,
      price: 90,
      mixed: true,
    });
  });

  it('ignores other stations, other items and buy orders', () => {
    expect(
      listedOn([order({ location_id: 1 }), order({ type_id: 35 }), order({ is_buy_order: true })])
    ).toBeUndefined();
  });

  it('leaves the row alone without orders', () => {
    expect(withOwnListing(row, undefined)).toBe(row);
    expect(listedOn()).toBeUndefined();
  });

  it('never prices under your own listing', () => {
    const marked = withOwnListing(row, ownListingsOf(snapshot([order()])));
    expect(marked.mode === 'list' && marked.sale).toMatchObject({
      price: 100,
      unitsAhead: 3,
      daysToSell: 2,
      demandCapUnits: 7,
    });
  });
});
