import { describe, expect, it } from 'vitest';
import { buildAssetTree, type EngineAsset } from '@/engine/assetTree';
import { yoursHere, yoursHereIsEmpty, type CachedRead, type YoursHereInput } from './yoursHere';

const JITA_44 = 60003760;
const ELSEWHERE = 60008494;
const FORTIZAR = 1035466617946;
const A = { characterId: 1, name: 'Pilot A' };
const B = { characterId: 2, name: 'Pilot B' };
const OLD = new Date('2026-12-01T00:00:00Z');
const NEW = new Date('2026-12-02T00:00:00Z');

const read = <T>(data: T, fetchedAt = NEW): CachedRead<T> => ({ data, fetchedAt });

function asset(
  item_id: number,
  location_id: number,
  location_type: EngineAsset['location_type'],
  type_id = 34,
  quantity = 1
): EngineAsset {
  return { item_id, type_id, quantity, location_id, location_type, location_flag: 'Hangar' };
}

const here = new Set([JITA_44, FORTIZAR]);
const prices = new Map([
  [34, 5],
  [587, 1000],
]);

function input(overrides: Partial<YoursHereInput> = {}): YoursHereInput {
  return {
    characters: [A, B],
    systemId: 30000142,
    isHere: (id) => here.has(id),
    priceByTypeId: prices,
    assets: new Map(),
    clones: new Map(),
    jobs: new Map(),
    orders: new Map(),
    planets: new Map(),
    ...overrides,
  };
}

describe('yoursHere', () => {
  it('values assets per place in the system and Character, with nested items, like the Assets tree', () => {
    const aAssets = [
      asset(10, JITA_44, 'station', 587),
      asset(11, 10, 'item', 34, 100),
      asset(12, ELSEWHERE, 'station', 587),
    ];
    const bAssets = [asset(20, FORTIZAR, 'item', 34, 4)];
    const result = yoursHere(
      input({
        assets: new Map([
          [1, read(aAssets, OLD)],
          [2, read(bAssets)],
        ]),
      })
    );
    const jita = buildAssetTree(aAssets, prices).find((s) => s.locationId === JITA_44);
    expect(result.assets).toEqual({
      status: 'ready',
      fetchedAt: OLD,
      rows: [
        {
          characterId: 1,
          characterName: 'Pilot A',
          locationId: JITA_44,
          value: 1500,
          fetchedAt: OLD,
        },
        {
          characterId: 2,
          characterName: 'Pilot B',
          locationId: FORTIZAR,
          value: 20,
          fetchedAt: NEW,
        },
      ],
      notLoaded: [],
    });
    expect(jita?.estimatedValue).toBe(1500);
  });

  it('marks a group never read on this device as not loaded, never as empty', () => {
    const result = yoursHere(input());
    expect(result.assets).toEqual({ status: 'notLoaded' });
    expect(result.colonies).toEqual({ status: 'notLoaded' });
    expect(yoursHereIsEmpty(result)).toBe(false);
  });

  it('counts jump clones per Character in the system', () => {
    const result = yoursHere(
      input({
        clones: new Map([
          [
            1,
            read({
              jump_clones: [
                { location_id: JITA_44 },
                { location_id: FORTIZAR },
                { location_id: ELSEWHERE },
              ],
            }),
          ],
          [2, read({ jump_clones: [{ location_id: ELSEWHERE }] })],
        ]),
      })
    );
    expect(result.clones).toEqual({
      status: 'ready',
      fetchedAt: NEW,
      rows: [{ characterId: 1, characterName: 'Pilot A', clones: 2 }],
      notLoaded: [],
    });
  });

  it('keeps only open, unpaused jobs at a facility in the system', () => {
    const job = (facility_id: number, status: string, end_date = '2026-12-03T01:00:00Z') => ({
      facility_id,
      status,
      end_date,
    });
    const result = yoursHere(
      input({
        jobs: new Map([
          [
            2,
            read([
              job(FORTIZAR, 'active'),
              job(FORTIZAR, 'delivered'),
              job(FORTIZAR, 'paused'),
              job(ELSEWHERE, 'active'),
              job(JITA_44, 'ready', '2026-12-03T02:00:00Z'),
            ]),
          ],
        ]),
      })
    );
    expect(result.jobs).toEqual({
      status: 'ready',
      fetchedAt: NEW,
      rows: [
        {
          characterId: 2,
          characterName: 'Pilot B',
          jobs: [job(FORTIZAR, 'active'), job(JITA_44, 'ready', '2026-12-03T02:00:00Z')],
        },
      ],
      notLoaded: ['Pilot A'],
    });
  });

  it('counts sell and buy orders in the system and the ISK listed', () => {
    const result = yoursHere(
      input({
        orders: new Map([
          [
            1,
            read([
              { location_id: JITA_44, price: 10, volume_remain: 5 },
              { location_id: FORTIZAR, price: 2, volume_remain: 50, is_buy_order: true },
              { location_id: ELSEWHERE, price: 1000, volume_remain: 1 },
            ]),
          ],
        ]),
      })
    );
    expect(result.orders).toEqual({
      status: 'ready',
      fetchedAt: NEW,
      rows: [{ characterId: 1, characterName: 'Pilot A', sell: 1, buy: 1, isk: 150 }],
      notLoaded: ['Pilot B'],
    });
  });

  it('lists colonies in the system by planet type for every Character', () => {
    const result = yoursHere(
      input({
        planets: new Map([
          [
            1,
            read([
              { solar_system_id: 30000142, planet_type: 'lava' },
              { solar_system_id: 30000144, planet_type: 'gas' },
            ]),
          ],
          [2, read([{ solar_system_id: 30000142, planet_type: 'barren' }], OLD)],
        ]),
      })
    );
    expect(result.colonies).toEqual({
      status: 'ready',
      fetchedAt: OLD,
      rows: [
        { characterId: 1, characterName: 'Pilot A', planetTypes: ['lava'] },
        { characterId: 2, characterName: 'Pilot B', planetTypes: ['barren'] },
      ],
      notLoaded: [],
    });
  });

  it('names the Characters a group was never read for, and is not empty while any is missing', () => {
    const none = new Map([[1, read([])]]);
    const partly = yoursHere(
      input({
        assets: none,
        clones: new Map([[1, read({ jump_clones: [] })]]),
        jobs: none,
        orders: none,
        planets: none,
      })
    );
    expect(partly.assets).toMatchObject({ status: 'ready', rows: [], notLoaded: ['Pilot B'] });
    expect(yoursHereIsEmpty(partly)).toBe(false);
  });

  it('is empty only when every group was read for every Character and none has anything here', () => {
    const none = new Map([[1, read([])]]);
    const result = yoursHere(
      input({
        characters: [A],
        assets: none,
        clones: new Map([[1, read({ jump_clones: [] })]]),
        jobs: none,
        orders: none,
        planets: none,
      })
    );
    expect(yoursHereIsEmpty(result)).toBe(true);
  });
});
