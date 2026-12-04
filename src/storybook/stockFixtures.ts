import type { StockList } from '@/engine/stockTargets/stockLists';
import type { CharacterAsset, CharacterBlueprint, MarketOrder } from '@/esi/endpoints';
import { walletFixtureRoutes } from './esiFixtureRoutes';
import type { FixtureRoute } from './fixtureFetch';
import { SAMPLE_CHARACTERS, sampleDate } from './sampleData';
import { DAY_MS } from '@/lib/age';

const DODIXIE = 60011866;
const HEK = 60005686;
const TAMA_FORT = 1_035_466_617_946;
const TAMA_SYSTEM = 30002813;

export const STOCK_SCOPES: readonly string[] = [
  'esi-wallet.read_character_wallet.v1',
  'esi-assets.read_assets.v1',
  'esi-markets.read_character_orders.v1',
  'esi-universe.read_structures.v1',
  'esi-characters.read_blueprints.v1',
];

type Line = [number, number, number, number, number];

const DODIXIE_LINES: Line[] = [
  [2185, 50, 0, 0, 1_150_000],
  [2488, 100, 0, 40, 520_000],
  [2456, 60, 12, 0, 640_000],
  [2048, 20, 4, 20, 610_000],
  [3831, 30, 31, 0, 1_890_000],
  [28668, 5_000, 1_200, 2_000, 11_800],
  [222, 20_000, 26_000, 0, 32],
  [12608, 10_000, 9_400, 0, 610],
  [31718, 25, 25, 5, 410_000],
  [11269, 15, 0, 0, 2_250_000],
  [1999, 40, 22, 0, 930_000],
  [2281, 30, 30, 0, 1_420_000],
  [3841, 25, 10, 15, 3_250_000],
  [4405, 40, 44, 0, 1_210_000],
  [12058, 15, 15, 0, 680_000],
];

const HEK_LINES: Line[] = [
  [2185, 20, 20, 0, 1_150_000],
  [2048, 10, 11, 0, 610_000],
  [28668, 2_000, 1_400, 0, 11_800],
  [3841, 10, 10, 2, 3_250_000],
];

const TAMA_LINES: Line[] = [
  [2488, 50, 50, 0, 520_000],
  [4405, 20, 20, 0, 1_210_000],
  [222, 10_000, 12_000, 0, 32],
];

const MARKETS: Array<{ id: string; name: string; locationId: number; lines: Line[] }> = [
  {
    id: 'sample-dodixie',
    name: 'Dodixie Federation Navy hub restock',
    locationId: DODIXIE,
    lines: DODIXIE_LINES,
  },
  { id: 'sample-hek', name: 'Hek seed', locationId: HEK, lines: HEK_LINES },
  { id: 'sample-tama', name: 'Tama staging', locationId: TAMA_FORT, lines: TAMA_LINES },
];

export const SAMPLE_STOCK_LISTS: readonly StockList[] = MARKETS.map((m) => ({
  id: m.id,
  name: m.name,
  locationId: m.locationId,
  items: m.lines.map(([typeId, target]) => ({ typeId, target })),
}));

const SELLER = SAMPLE_CHARACTERS[0].characterId;

function sellOrders(now = Date.now()): MarketOrder[] {
  let id = 6_200_000_000;
  return MARKETS.flatMap((m) =>
    m.lines
      .filter(([, , listed]) => listed > 0)
      .map(([typeId, , listed, , price]) => ({
        order_id: id++,
        type_id: typeId,
        region_id: 10000032,
        location_id: m.locationId,
        is_corporation: false,
        price: Math.round(price * 1.18),
        volume_remain: listed,
        volume_total: listed,
        issued: sampleDate(3 * DAY_MS, now),
        duration: 90,
        range: 'station',
      }))
  );
}

function hangarAssets(): CharacterAsset[] {
  let id = 1_044_000_000_000;
  return MARKETS.flatMap((m) =>
    m.lines
      .filter(([, , , inHangar]) => inHangar > 0)
      .map(([typeId, , , inHangar]) => ({
        item_id: id++,
        type_id: typeId,
        quantity: inHangar,
        location_id: m.locationId,
        location_type: m.locationId > 100_000_000 ? ('item' as const) : ('station' as const),
        location_flag: 'Hangar',
        is_singleton: false,
      }))
  );
}

function blueprints(): CharacterBlueprint[] {
  return [
    { type_id: 2186, runs: -1, material_efficiency: 10, time_efficiency: 20 },
    { type_id: 12609, runs: 40, material_efficiency: 8, time_efficiency: 16 },
  ].map((bp, index) => ({
    ...bp,
    item_id: 1_045_000_000_000 + index,
    quantity: bp.runs === -1 ? -1 : -2,
    location_id: DODIXIE,
    location_flag: 'Hangar',
  }));
}

const PRICES = new Map(MARKETS.flatMap((m) => m.lines.map(([typeId, , , , p]) => [typeId, p])));

const STATIONS: Record<number, { name: string; system_id: number; type_id: number }> = {
  [DODIXIE]: {
    name: 'Dodixie IX - Moon 20 - Federation Navy Assembly Plant',
    system_id: 30002659,
    type_id: 1529,
  },
  [HEK]: {
    name: 'Hek VIII - Moon 12 - Boundless Creation Factory',
    system_id: 30002053,
    type_id: 1529,
  },
};

const SYSTEMS: Record<number, { name: string; security_status: number }> = {
  30002659: { name: 'Dodixie', security_status: 0.87 },
  30002053: { name: 'Hek', security_status: 0.5 },
  [TAMA_SYSTEM]: { name: 'Tama', security_status: 0.3 },
};

export function stockFixtureRoutes(): FixtureRoute[] {
  const own = String.raw`^/characters/(\d+)`;
  const at = (tail: string) => new RegExp(`${own}${tail}$`);
  const isSeller = (path: string) => Number(at('/.*').exec(path)?.[1]) === SELLER;
  return [
    ...walletFixtureRoutes(),
    {
      path: at('/blueprints'),
      respond: ({ url }) => ({
        body: isSeller(url.pathname) ? blueprints() : [],
        headers: { 'X-Pages': '1' },
      }),
    },
    {
      path: at('/location'),
      respond: () => ({ body: { solar_system_id: 30002659, station_id: DODIXIE } }),
    },
    { path: at('/skills'), respond: () => ({ body: { skills: [], total_sp: 0 } }) },
    { path: at('/standings/?'), respond: () => ({ body: [] }) },
    { path: at('/implants'), respond: () => ({ body: [] }) },
    {
      path: at('/assets'),
      respond: ({ url }) => ({
        body: isSeller(url.pathname) ? hangarAssets() : [],
        headers: { 'X-Pages': '1' },
      }),
    },
    {
      path: at('/orders'),
      respond: ({ url }) => ({ body: isSeller(url.pathname) ? sellOrders() : [] }),
    },
    { path: '/tranquility/latest/', respond: () => ({ body: { release: 'fixture' } }) },
    {
      path: /^\/tranquility\/fixture\/npcStations\/(\d+)\.json$/,
      respond: ({ url }) => {
        const station = STATIONS[Number(/(\d+)\.json$/.exec(url.pathname)?.[1])];
        return { body: { solarSystemID: station?.system_id, typeID: station?.type_id } };
      },
    },
    {
      path: /^\/tranquility\/fixture\/mapSolarSystems\/(\d+)\.json$/,
      respond: ({ url }) => {
        const system = SYSTEMS[Number(/(\d+)\.json$/.exec(url.pathname)?.[1])];
        return { body: { name: { en: system?.name }, securityStatus: system?.security_status } };
      },
    },
    {
      path: /^\/universe\/structures\/(\d+)$/,
      respond: () => ({
        body: {
          name: 'Tama - Brass Meridian Fortizar',
          owner_id: 98765432,
          solar_system_id: TAMA_SYSTEM,
          type_id: 35833,
        },
      }),
    },
    {
      path: '/aggregates/',
      respond: ({ url }) => ({
        body: Object.fromEntries(
          (url.searchParams.get('types') ?? '')
            .split(',')
            .map(Number)
            .map((typeId) => [
              typeId,
              {
                sell: { min: PRICES.get(typeId) ?? 0, volume: 5_000, orderCount: 12 },
                buy: { max: (PRICES.get(typeId) ?? 0) * 0.85, volume: 5_000, orderCount: 8 },
              },
            ])
        ),
      }),
    },
  ];
}
