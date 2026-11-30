import { describe, expect, it } from 'vitest';
import { ASSET_LOCATIONS_KEPT, assetValueByLocation } from './assetLocations';

const PLEX = 44992;
const JITA = 60003760;
const KEEPSTAR = 1_035_466_617_946;
const SYSTEM = 30000142;

const prices = new Map([
  [34, 10],
  [587, 1_000],
  [3467, 50],
]);

describe('assetValueByLocation', () => {
  it('values a ship and its cargo at the station it docks in', () => {
    expect(
      assetValueByLocation(
        [
          {
            item_id: 1,
            type_id: 587,
            quantity: 1,
            location_id: JITA,
            location_type: 'station',
            location_flag: 'Hangar',
          },
          {
            item_id: 2,
            type_id: 34,
            quantity: 5,
            location_id: 1,
            location_type: 'item',
            location_flag: 'Cargo',
          },
          {
            item_id: 3,
            type_id: 34,
            quantity: 2,
            location_id: JITA,
            location_type: 'station',
            location_flag: 'Hangar',
          },
        ],
        prices
      )
    ).toEqual([{ id: JITA, kind: 'station', value: 1_070 }]);
  });

  it('files a structure hangar under the structure and a ship in space as in space', () => {
    expect(
      assetValueByLocation(
        [
          {
            item_id: 1,
            type_id: 3467,
            quantity: 4,
            location_id: KEEPSTAR,
            location_type: 'item',
            location_flag: 'Hangar',
          },
          {
            item_id: 2,
            type_id: 587,
            quantity: 1,
            location_id: SYSTEM,
            location_type: 'solar_system',
            location_flag: 'Hangar',
          },
          {
            item_id: 3,
            type_id: 34,
            quantity: 1,
            location_id: 2,
            location_type: 'item',
            location_flag: 'Cargo',
          },
        ],
        prices
      )
    ).toEqual([
      { id: SYSTEM, kind: 'space', value: 1_010 },
      { id: KEEPSTAR, kind: 'structure', value: 200 },
    ]);
  });

  it('leaves PLEX and unpriced locations out, and uses an item value over its type price', () => {
    expect(
      assetValueByLocation(
        [
          {
            item_id: 1,
            type_id: PLEX,
            quantity: 9,
            location_id: JITA,
            location_type: 'station',
            location_flag: 'Hangar',
          },
          {
            item_id: 2,
            type_id: 999,
            quantity: 1,
            location_id: KEEPSTAR,
            location_type: 'other',
            location_flag: 'Hangar',
          },
          {
            item_id: 3,
            type_id: 34,
            quantity: 1,
            location_id: JITA,
            location_type: 'station',
            location_flag: 'Hangar',
          },
        ],
        new Map([...prices, [PLEX, 5_000_000]]),
        new Map([[3, 800]])
      )
    ).toEqual([{ id: JITA, kind: 'station', value: 800 }]);
  });

  it('keeps the largest locations and folds the rest into one', () => {
    const assets = Array.from({ length: ASSET_LOCATIONS_KEPT + 3 }, (_, i) => ({
      item_id: i + 1,
      type_id: 34,
      quantity: i + 1,
      location_id: 60_000_000 + i,
      location_type: 'station' as const,
      location_flag: 'Hangar',
    }));
    const out = assetValueByLocation(assets, prices);
    expect(out).toHaveLength(ASSET_LOCATIONS_KEPT);
    expect(out[0]).toEqual({
      id: 60_000_000 + ASSET_LOCATIONS_KEPT + 2,
      kind: 'station',
      value: (ASSET_LOCATIONS_KEPT + 3) * 10,
    });
    expect(out[out.length - 1]).toEqual({ id: 0, kind: 'other', value: (1 + 2 + 3 + 4) * 10 });
    expect(out.reduce((sum, row) => sum + row.value, 0)).toBe(
      assets.reduce((sum, a) => sum + a.quantity * 10, 0)
    );
  });
});
