import { ARDEN, MIRA, STATIONS, TOBIN } from '../../world/cast';
import { T } from '../../world/catalog';
import { fairPrice, tick4 } from '../../world/market';
import { AMARR, ARDEN_SHIPS, CAST_IDS, DAY, HOUR, KHANID_PRIME, NOW, TT } from './data';

export interface AssetRow {
  item_id: number;
  type_id: number;
  quantity: number;
  location_id: number;
  location_type: 'station' | 'item';
  location_flag: string;
  is_singleton: boolean;
}

interface ShipSpec {
  typeId: number;
  name: string;
  itemId?: number;
  fit?: readonly (readonly [typeId: number, flag: string])[];
}
interface PlaceSpec {
  station: number;
  ships?: ShipSpec[];
  stacks: [typeId: number, quantity: number][];
}

const slots = (prefix: string, typeId: number, count: number, from = 0) =>
  Array.from({ length: count }, (_, i) => [typeId, `${prefix}${from + i}`] as const);

export const DRAKE_FIT = [
  ...slots('HiSlot', TT.hml2, 6),
  ...slots('MedSlot', TT.lse2, 2),
  ...slots('MedSlot', TT.mshII, 2, 2),
  ...slots('LoSlot', TT.bcs2, 3),
  ...slots('LoSlot', TT.dcu2, 1, 3),
  ...slots('RigSlot', TT.mcdfe2, 3),
] as const;

const ARDEN_PLACES: PlaceSpec[] = [
  {
    station: KHANID_PRIME.stationId,
    ships: [
      {
        typeId: TT.drake,
        name: ARDEN_SHIPS.newDrake.name,
        itemId: ARDEN_SHIPS.newDrake.itemId,
        fit: DRAKE_FIT,
      },
    ],
    stacks: [
      [TT.scourgeFuryHM, 4_200],
      [T.damagedAnn, 160],
      [T.smashedTriggerUnit, 70],
      [T.friedInterfaceCircuit, 22],
      [T.wardConsole, 48],
      [T.lorentzFluid, 60],
      [T.alloyedTritaniumBar, 380],
      [T.meltedCapacitorConsole, 120],
      [T.contaminatedNanite, 90],
    ],
  },
  {
    station: AMARR.stationId,
    ships: [
      {
        typeId: TT.drake,
        name: ARDEN_SHIPS.amarrDrake.name,
        itemId: ARDEN_SHIPS.amarrDrake.itemId,
        fit: DRAKE_FIT,
      },
      {
        typeId: T.hurricane,
        name: ARDEN_SHIPS.amarrHurricane.name,
        itemId: ARDEN_SHIPS.amarrHurricane.itemId,
      },
    ],
    stacks: [
      [T.largeShieldExtenderII, 6],
      [T.mwd500II, 4],
      [TT.scourgeFuryHM, 9_000],
      [T.hobgoblinII, 140],
    ],
  },
];

const MIRA_PLACES: PlaceSpec[] = [
  {
    station: STATIONS.dodixie,
    ships: [
      { typeId: T.hurricane, name: 'Salt Hurricane 1' },
      { typeId: T.retriever, name: 'Salt Retriever 1' },
      { typeId: T.retriever, name: 'Salt Retriever 2' },
      { typeId: T.retriever, name: 'Salt Retriever 3' },
    ],
    stacks: [
      [T.tritanium, 2_100_000],
      [T.pyerite, 640_000],
      [T.largeShieldExtenderII, 8],
    ],
  },
  {
    station: STATIONS.tunttaras,
    stacks: [
      [T.largeShieldExtenderII, 22],
      [T.nanitePaste, 900],
    ],
  },
];

const TOBIN_PLACES: PlaceSpec[] = [
  {
    station: STATIONS.jita,
    ships: [
      { typeId: T.occator, name: 'Long Lamp' },
      { typeId: T.iteronV, name: 'Parcel Post 1' },
      { typeId: T.iteronV, name: 'Parcel Post 2' },
      { typeId: T.badger, name: 'Parcel Post 3' },
    ],
    stacks: [
      [T.cScordite, 480_000],
      [T.tritanium, 2_400_000],
    ],
  },
  {
    station: STATIONS.rens,
    ships: [{ typeId: T.viator, name: 'Needle and Thread' }],
    stacks: [],
  },
];

const PLACES: Record<number, PlaceSpec[]> = {
  [ARDEN.id]: ARDEN_PLACES,
  [MIRA.id]: MIRA_PLACES,
  [TOBIN.id]: TOBIN_PLACES,
};

const SHIP_NAMES = new Map<number, string>();
const assetCache = new Map<number, AssetRow[]>();

export function characterAssetRows(characterId: number): AssetRow[] {
  const hit = assetCache.get(characterId);
  if (hit) return hit;
  const rows: AssetRow[] = [];
  let id = 2_200_000_000 + (characterId % 100) * 10_000_000;
  const next = () => {
    id += 1;
    return id;
  };
  for (const place of PLACES[characterId]!) {
    for (const ship of place.ships ?? []) {
      const itemId = ship.itemId ?? next();
      SHIP_NAMES.set(itemId, ship.name);
      rows.push({
        item_id: itemId,
        type_id: ship.typeId,
        quantity: 1,
        location_id: place.station,
        location_type: 'station',
        location_flag: 'Hangar',
        is_singleton: true,
      });
      for (const [typeId, flag] of ship.fit ?? []) {
        rows.push({
          item_id: next(),
          type_id: typeId,
          quantity: 1,
          location_id: itemId,
          location_type: 'item',
          location_flag: flag,
          is_singleton: true,
        });
      }
    }
    for (const [typeId, quantity] of place.stacks) {
      rows.push({
        item_id: next(),
        type_id: typeId,
        quantity,
        location_id: place.station,
        location_type: 'station',
        location_flag: 'Hangar',
        is_singleton: false,
      });
    }
  }
  assetCache.set(characterId, rows);
  return rows;
}

export function assetNameRows(itemIds: number[]): { item_id: number; name: string }[] {
  for (const id of CAST_IDS) characterAssetRows(id);
  return itemIds
    .filter((itemId) => SHIP_NAMES.has(itemId))
    .map((itemId) => ({ item_id: itemId, name: SHIP_NAMES.get(itemId)! }));
}

export const hubPrice = (typeId: number): number => fairPrice(AMARR.stationId, typeId);

export function assetLocationValues(
  characterId: number
): { id: number; kind: 'station'; value: number }[] {
  const rows = characterAssetRows(characterId);
  const rootOf = new Map<number, number>();
  for (const row of rows)
    if (row.location_type === 'station') rootOf.set(row.item_id, row.location_id);
  const byStation = new Map<number, number>();
  for (const row of rows) {
    const station = row.location_type === 'station' ? row.location_id : rootOf.get(row.location_id);
    if (station === undefined) continue;
    byStation.set(station, (byStation.get(station) ?? 0) + row.quantity * hubPrice(row.type_id));
  }
  return [...byStation]
    .map(([id, value]) => ({ id, kind: 'station' as const, value: Math.round(value) }))
    .sort((a, b) => b.value - a.value);
}

export const assetTotal = (characterId: number): number =>
  assetLocationValues(characterId).reduce((sum, row) => sum + row.value, 0);

export interface OrderRow {
  order_id: number;
  type_id: number;
  region_id: number;
  location_id: number;
  is_buy_order: boolean;
  is_corporation: boolean;
  price: number;
  volume_total: number;
  volume_remain: number;
  min_volume: number;
  issued: string;
  duration: number;
  range: string;
  escrow?: number;
}

interface OrderSpec {
  id: number;
  owner: number;
  typeId: number;
  total: number;
  remain: number;
  ageDays: number;
  buy?: boolean;
  priceFactor?: number;
}

export const NEEDS_YOU_TYPE = T.wardConsole;
export const NEEDS_YOU_UNDERCUT = 0.984;

export const ORDER_SPECS: readonly OrderSpec[] = [
  { id: 6_400_000_001, owner: ARDEN.id, typeId: T.damagedAnn, total: 300, remain: 180, ageDays: 3 },
  {
    id: 6_400_000_002,
    owner: ARDEN.id,
    typeId: T.smashedTriggerUnit,
    total: 200,
    remain: 110,
    ageDays: 5,
  },
  {
    id: 6_400_000_003,
    owner: ARDEN.id,
    typeId: NEEDS_YOU_TYPE,
    total: 120,
    remain: 70,
    ageDays: 4,
  },
  {
    id: 6_400_000_004,
    owner: ARDEN.id,
    typeId: T.lorentzFluid,
    total: 150,
    remain: 90,
    ageDays: 2,
  },
  {
    id: 6_400_000_005,
    owner: ARDEN.id,
    typeId: TT.scourgeFuryHM,
    total: 6_000,
    remain: 4_000,
    ageDays: 6,
    buy: true,
    priceFactor: 0.93,
  },
  {
    id: 6_400_000_006,
    owner: MIRA.id,
    typeId: T.largeShieldExtenderII,
    total: 10,
    remain: 6,
    ageDays: 5,
  },
  {
    id: 6_400_000_007,
    owner: TOBIN.id,
    typeId: T.cScordite,
    total: 500_000,
    remain: 300_000,
    ageDays: 7,
  },
];

export const orderPrice = (spec: OrderSpec): number =>
  tick4(fairPrice(AMARR.stationId, spec.typeId) * (spec.priceFactor ?? 1));

export function characterOrderRows(characterId: number): OrderRow[] {
  return ORDER_SPECS.filter((spec) => spec.owner === characterId).map((spec) => ({
    order_id: spec.id,
    type_id: spec.typeId,
    region_id: AMARR.regionId,
    location_id: AMARR.stationId,
    is_buy_order: spec.buy ?? false,
    is_corporation: false,
    price: orderPrice(spec),
    volume_total: spec.total,
    volume_remain: spec.remain,
    min_volume: 1,
    issued: new Date(NOW - spec.ageDays * DAY - 3 * HOUR).toISOString(),
    duration: 90,
    range: spec.buy ? 'station' : 'region',
    ...(spec.buy ? { escrow: Math.round(orderPrice(spec) * spec.remain * 100) / 100 } : {}),
  }));
}

export function orderLayers(characterId: number): { sellStock: number; escrow: number } {
  let sellStock = 0;
  let escrow = 0;
  for (const row of characterOrderRows(characterId)) {
    if (row.is_buy_order) escrow += row.escrow ?? 0;
    else sellStock += row.price * row.volume_remain;
  }
  return { sellStock: Math.round(sellStock), escrow: Math.round(escrow) };
}

export const CONTRACT = {
  id: 162_881_204,
  ownerId: ARDEN.id,
  value: Math.round(3 * hubPrice(T.largeShieldExtenderII)),
  typeId: T.largeShieldExtenderII,
  quantity: 3,
  startedDaysAgo: 2,
};
