import { describe, expect, it } from 'vitest';
import {
  buildAssetLocations,
  buildSnapshotRow,
  findMissingDays,
  lacksLayer,
  utcDay,
  type NetWorthSnapshotRow,
} from './snapshot';

const PLEX = 44992;
const NOW = Date.UTC(2026, 9, 7, 13, 0, 0);
const JITA = 60003760;

const base = {
  characterId: 1,
  now: NOW,
  hubId: 'jita',
  wallet: 1_000,
  assets: [
    { type_id: 34, quantity: 10, item_id: 1, location_id: JITA, location_type: 'station' as const },
    {
      type_id: PLEX,
      quantity: 5,
      item_id: 2,
      location_flag: 'Hangar',
      location_id: JITA,
      location_type: 'station' as const,
    },
  ],
  orders: [
    { is_buy_order: true, escrow: 300 },
    { is_buy_order: false, escrow: 999, price: 10, volume_remain: 3 },
    { is_buy_order: true },
    { is_buy_order: false, is_corporation: true, price: 100, volume_remain: 100 },
  ],
  priceByTypeId: new Map([
    [34, 6],
    [PLEX, 4_000_000],
  ]),
};

describe('utcDay', () => {
  it('formats the UTC calendar day', () => {
    expect(utcDay(Date.UTC(2026, 0, 2, 23, 59))).toBe('2026-01-02');
  });
});

describe('buildSnapshotRow', () => {
  it('keeps PLEX out of the asset value', () => {
    const row = buildSnapshotRow(base);
    expect(row).toEqual({
      id: '1:2026-10-07',
      characterId: 1,
      day: '2026-10-07',
      wallet: 1_000,
      assetValue: 60,
      escrow: 300,
      sellStock: 30,
      hubId: 'jita',
      updatedAt: NOW,
    });
  });

  it('keeps the asset value by location off the synced row', () => {
    expect(buildSnapshotRow(base)).not.toHaveProperty('assetLocations');
    expect(buildSnapshotRow(base)).not.toHaveProperty('locations');
  });

  it("adds an item's own value (an abyssal module's last known estimate) instead of a type price", () => {
    const row = buildSnapshotRow({
      ...base,
      assets: [...base.assets, { type_id: 47832, quantity: 1, item_id: 3 }],
      priceByTypeId: new Map([...base.priceByTypeId, [47832, 1]]),
      itemValueByItemId: new Map([[3, 80_000_000]]),
    });
    expect(row?.assetValue).toBe(80_000_060);
  });

  it('counts only buy-order escrow', () => {
    expect(
      buildSnapshotRow({ ...base, orders: [{ is_buy_order: false, escrow: 5 }] })?.escrow
    ).toBe(0);
  });

  it('values remaining sell-order stock as volume_remain x price, skipping corp orders', () => {
    expect(buildSnapshotRow(base)?.sellStock).toBe(30);
    expect(
      buildSnapshotRow({ ...base, orders: [{ is_buy_order: true, escrow: 5, price: 9 }] })
        ?.sellStock
    ).toBe(0);
  });

  it('never counts PLEX, in a hangar or elsewhere', () => {
    const row = buildSnapshotRow({
      ...base,
      assets: [
        { type_id: PLEX, quantity: 5, item_id: 2, location_flag: 'Hangar' },
        { type_id: PLEX, quantity: 5, item_id: 3, location_flag: 'CorpDeliveries' },
      ],
    });
    expect(row?.assetValue).toBe(0);
    expect(row).not.toHaveProperty('plexValue');
  });

  it('writes no row when a source is missing a permission', () => {
    expect(buildSnapshotRow({ ...base, wallet: null })).toBeNull();
    expect(buildSnapshotRow({ ...base, assets: null })).toBeNull();
    expect(buildSnapshotRow({ ...base, orders: null })).toBeNull();
  });
});

describe('buildAssetLocations', () => {
  it("splits the day's asset value by station under the snapshot's id, PLEX left out", () => {
    expect(buildAssetLocations(base)).toEqual({
      id: '1:2026-10-07',
      characterId: 1,
      day: '2026-10-07',
      recordedAt: NOW,
      locations: [{ id: JITA, kind: 'station', value: 60 }],
    });
  });

  it('marks the day unsplit when an asset has no location or the assets were not read', () => {
    const unsplit = {
      id: '1:2026-10-07',
      characterId: 1,
      day: '2026-10-07',
      recordedAt: NOW,
      locations: [],
      unsplit: 'unlocated',
    };
    expect(
      buildAssetLocations({
        ...base,
        assets: [...base.assets, { type_id: 34, quantity: 1, item_id: 9 }],
      })
    ).toEqual(unsplit);
    expect(buildAssetLocations({ ...base, assets: null })).toEqual(unsplit);
  });
});

describe('findMissingDays', () => {
  it('lists days with no row between the first and last, never interpolating', () => {
    expect(findMissingDays(['2026-10-01', '2026-10-04', '2026-10-02'])).toEqual(['2026-10-03']);
    expect(findMissingDays([])).toEqual([]);
  });
});

describe('lacksLayer', () => {
  const row = buildSnapshotRow(base) as NetWorthSnapshotRow;

  it('is false for a row that carries every layer, even at 0', () => {
    expect(lacksLayer(row)).toBe(false);
    expect(lacksLayer({ ...row, sellStock: 0 })).toBe(false);
  });

  it('is true for a row written before the Sell orders layer existed', () => {
    const old = { ...row };
    delete old.sellStock;
    expect(lacksLayer(old)).toBe(true);
  });

  it('is true for a row without the contracts layer only when the Character holds the permission', () => {
    expect(lacksLayer(row, { contracts: true })).toBe(true);
    expect(lacksLayer({ ...row, contractStock: 0 }, { contracts: true })).toBe(false);
    expect(lacksLayer(row, { contracts: false })).toBe(false);
  });
});

describe('buildSnapshotRow contract stock', () => {
  it('leaves the layer off the row when contracts could not be read', () => {
    expect(buildSnapshotRow(base)).not.toHaveProperty('contractStock');
    expect(buildSnapshotRow({ ...base, contractStock: null })).not.toHaveProperty('contractStock');
  });

  it('writes the value, zero included, when contracts were read', () => {
    const empty = { contracts: [], itemsByContractId: new Map() };
    expect(buildSnapshotRow({ ...base, contractStock: empty })?.contractStock).toBe(0);
    const open = {
      contracts: [
        {
          contract_id: 7,
          issuer_id: 1,
          acceptor_id: 0,
          type: 'item_exchange' as const,
          status: 'outstanding' as const,
          for_corporation: false,
          date_expired: '2026-10-20T00:00:00Z',
        },
      ],
      itemsByContractId: new Map([
        [7, [{ record_id: 1, type_id: 34, quantity: 10, is_included: true }]],
      ]),
    };
    expect(buildSnapshotRow({ ...base, contractStock: open })?.contractStock).toBe(60);
  });
});
