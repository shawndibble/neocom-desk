import { readFileSync } from 'node:fs';
import { BASE_PRICE } from '../../world/catalog';
import { ARDEN, MIRA, TOBIN } from '../../world/cast';

const data = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(`../../../../../public/data/${file}`, import.meta.url), 'utf8'));
const TYPE_ROWS =
  data<Record<string, { name: string; groupID: number; volume: number }>>('types.json');
const BY_NAME = new Map(Object.entries(TYPE_ROWS).map(([id, row]) => [row.name, Number(id)]));
export const tid = (name: string): number => {
  const id = BY_NAME.get(name);
  if (id === undefined) throw new Error(`V10: no type named ${name}`);
  return id;
};

export const SYSTEM = {
  dodixie: 30002659,
  botane: 30002661,
  yona: 30005017,
  jita: 30000142,
  oldManStar: 30005000,
  aunia: 30002657,
  home: 30004628,
  balle: 30002634,
} as const;

export const STATION = {
  dodixie: 60011866,
  yona: 60005227,
  jita: 60003760,
  oldManStar: 60009937,
  aunia: 60011872,
} as const;

export const STRUCT = {
  botane: 1_040_200_300_401,
  home: 1_040_500_700_902,
} as const;

export const STRUCTURES: Record<
  number,
  { name: string; solar_system_id: number; type_id: number; owner_id: number }
> = {
  [STRUCT.botane]: {
    name: 'Botane - Corner Store',
    solar_system_id: SYSTEM.botane,
    type_id: 35832,
    owner_id: 98_000_001,
  },
  [STRUCT.home]: {
    name: '3ZTV-V - Lattice Hearth',
    solar_system_id: SYSTEM.home,
    type_id: 35833,
    owner_id: 99_000_001,
  },
};

const priced: [string, number][] = [
  ['Vexor Navy Issue', 94_800_000],
  ['Heavy Neutron Blaster II', 1_240_000],
  ['50MN Microwarpdrive II', 560_000],
  ['Warp Disruptor II', 421_000],
  ['Medium Capacitor Booster II', 148_000],
  ['Stasis Webifier II', 389_000],
  ['Damage Control II', 548_000],
  ['Magnetic Field Stabilizer II', 1_640_000],
  ['Medium Armor Repairer II', 292_000],
  ['Medium Core Defense Field Extender II', 8_950_000],
  ['Medium Trimark Armor Pump II', 7_300_000],
  ['Medium Hybrid Burst Aerator II', 6_850_000],
  ['Mastodon', 1_080_000_000],
  ['Thanatos', 1_420_000_000],
  ['Null M', 126],
  ['Void M', 118],
  ['Antimatter Charge M', 38],
  ['Scourge Fury Heavy Missile', 236],
  ['Nanite Repair Paste', 17_950],
  ['Oxygen Isotopes', 612],
  ['Nitrogen Fuel Block', 1_790],
  ['Hydrogen Fuel Block', 1_710],
  ['Large Shield Extender II', 4_150_000],
  ['Ballistic Control System II', 1_240_000],
  ['Medium Shield Extender II', 164_000],
  ['Hammerhead II', 214_000],
  ['Catalyst', 1_480_000],
  ['Rifter', 560_000],
  ['Kestrel', 380_000],
  ['Zydrine', 1_340],
  ['Megacyte', 2_620],
  ['Nocxium', 628],
  ['Morphite', 12_400],
];
for (const [name, price] of priced) BASE_PRICE[tid(name)] = price;

export const T = {
  mastodon: tid('Mastodon'),
  thanatos: tid('Thanatos'),
  vexorNavy: tid('Vexor Navy Issue'),
  gila: tid('Gila'),
  rifter: tid('Rifter'),
  catalyst: tid('Catalyst'),
  kestrel: tid('Kestrel'),
  nullM: tid('Null M'),
  voidM: tid('Void M'),
  antimatterM: tid('Antimatter Charge M'),
  scourgeFury: tid('Scourge Fury Heavy Missile'),
  paste: tid('Nanite Repair Paste'),
  oxygen: tid('Oxygen Isotopes'),
  nitrogenBlock: tid('Nitrogen Fuel Block'),
  hydrogenBlock: tid('Hydrogen Fuel Block'),
  lse2: tid('Large Shield Extender II'),
  bcs2: tid('Ballistic Control System II'),
  dcu2: tid('Damage Control II'),
  mse2: tid('Medium Shield Extender II'),
  hammerhead2: tid('Hammerhead II'),
  zydrine: tid('Zydrine'),
  megacyte: tid('Megacyte'),
  nocxium: tid('Nocxium'),
  morphite: tid('Morphite'),
  blaster2: tid('Heavy Neutron Blaster II'),
  mwd2: tid('50MN Microwarpdrive II'),
  disruptor2: tid('Warp Disruptor II'),
  capBooster2: tid('Medium Capacitor Booster II'),
  webifier2: tid('Stasis Webifier II'),
  mfs2: tid('Magnetic Field Stabilizer II'),
  mar2: tid('Medium Armor Repairer II'),
  rigCore: tid('Medium Core Defense Field Extender II'),
  rigTrimark: tid('Medium Trimark Armor Pump II'),
  rigAerator: tid('Medium Hybrid Burst Aerator II'),
} as const;

export interface AssetRow {
  item_id: number;
  type_id: number;
  quantity: number;
  location_id: number;
  location_type: 'station' | 'other' | 'item';
  location_flag: string;
  is_singleton: boolean;
}

type Loose = [typeId: number, quantity: number];

interface PlaceSpec {
  id: number;
  structure?: boolean;
  ships?: [typeId: number, name: string][];
  loose: Loose[];
}

export interface Stage {
  vexor: boolean;
  atHome: boolean;
}

const FIT_VEXOR: [flag: string, typeId: number][] = [
  ...[0, 1, 2, 3].map((n) => [`HiSlot${n}`, T.blaster2] as [string, number]),
  ['MedSlot0', T.mwd2],
  ['MedSlot1', T.disruptor2],
  ['MedSlot2', T.capBooster2],
  ['MedSlot3', T.webifier2],
  ['LoSlot0', T.dcu2],
  ['LoSlot1', T.mfs2],
  ['LoSlot2', T.mfs2],
  ['LoSlot3', T.mar2],
  ['RigSlot0', T.rigCore],
  ['RigSlot1', T.rigTrimark],
  ['RigSlot2', T.rigAerator],
];

export const VEXOR_ITEMS: [typeId: number, quantity: number][] = [
  [T.vexorNavy, 1],
  ...FIT_VEXOR.map(([, typeId]) => [typeId, 1] as [number, number]),
];

const DODIXIE_STOCK: Loose[] = [
  [T.lse2, 160],
  [T.bcs2, 240],
  [T.dcu2, 140],
  [T.mse2, 90],
  [T.hammerhead2, 90],
  [T.zydrine, 150_000],
  [T.megacyte, 110_000],
  [T.nocxium, 420_000],
  [T.morphite, 50_000],
  [T.nitrogenBlock, 4_200],
  [T.catalyst, 1],
  [T.kestrel, 2],
];

const BOTANE_STOCK: Loose[] = [
  [T.paste, 32_000],
  [T.voidM, 380_000],
  [T.nullM, 310_000],
  [T.antimatterM, 520_000],
  [T.scourgeFury, 240_000],
];

const YONA_STOCK: Loose[] = [
  [T.mse2, 22],
  [T.paste, 1_400],
];
const JITA_STOCK: Loose[] = [
  [T.dcu2, 3],
  [T.hammerhead2, 12],
  [T.capBooster2, 40],
  [T.rifter, 2],
];
const HOME_STOCK: Loose[] = [
  [T.voidM, 18_000],
  [T.paste, 600],
];

export const HAULED: Loose[] = [
  [T.paste, 4_000],
  [T.nullM, 120_000],
  [T.voidM, 90_000],
  [T.antimatterM, 110_000],
  [T.scourgeFury, 60_000],
  [T.nitrogenBlock, 1_100],
  [T.oxygen, 9_000],
];

function ardenPlaces(stage: Stage): PlaceSpec[] {
  const places: PlaceSpec[] = [
    { id: STATION.dodixie, ships: [[T.mastodon, 'Slow Freight']], loose: DODIXIE_STOCK },
    { id: STRUCT.botane, structure: true, loose: BOTANE_STOCK },
    { id: STATION.yona, ships: [[T.gila, 'Quiet Lantern']], loose: YONA_STOCK },
    { id: STATION.jita, loose: JITA_STOCK },
    {
      id: STRUCT.home,
      structure: true,
      loose: stage.atHome ? [...HOME_STOCK, ...HAULED] : HOME_STOCK,
    },
  ];
  return places;
}

let nextId = 2_100_000_000;
const SHIP_NAMES = new Map<number, string>();

function row(
  typeId: number,
  quantity: number,
  locationId: number,
  locationType: AssetRow['location_type'],
  flag: string,
  singleton: boolean
): AssetRow {
  nextId += 1;
  return {
    item_id: nextId,
    type_id: typeId,
    quantity,
    location_id: locationId,
    location_type: locationType,
    location_flag: flag,
    is_singleton: singleton,
  };
}

function placeRows(places: PlaceSpec[], rows: AssetRow[]) {
  for (const place of places) {
    const kind = place.structure ? 'other' : 'station';
    for (const [typeId, name] of place.ships ?? []) {
      const ship = row(typeId, 1, place.id, kind, 'Hangar', true);
      SHIP_NAMES.set(ship.item_id, name);
      rows.push(ship);
    }
    for (const [typeId, quantity] of place.loose)
      rows.push(row(typeId, quantity, place.id, kind, 'Hangar', false));
  }
}

export const VEXOR_CARGO: Loose[] = [
  [T.paste, 300],
  [T.antimatterM, 20_000],
];

export const VEXOR_NAME = 'Spare Lantern';

function vexorRows(rows: AssetRow[]) {
  nextId += 1;
  const shipId = nextId;
  SHIP_NAMES.set(shipId, VEXOR_NAME);
  rows.push({
    item_id: shipId,
    type_id: T.vexorNavy,
    quantity: 1,
    location_id: STATION.dodixie,
    location_type: 'station',
    location_flag: 'Hangar',
    is_singleton: true,
  });
  for (const [flag, typeId] of FIT_VEXOR) rows.push(row(typeId, 1, shipId, 'item', flag, true));
  for (const [typeId, quantity] of VEXOR_CARGO)
    rows.push(row(typeId, quantity, shipId, 'item', 'Cargo', false));
}

export function ardenAssets(stage: Stage): AssetRow[] {
  nextId = 2_100_000_000;
  const rows: AssetRow[] = [];
  placeRows(ardenPlaces(stage), rows);
  if (stage.vexor) vexorRows(rows);
  return rows;
}

export function miraAssets(): AssetRow[] {
  nextId = 2_200_000_000;
  const rows: AssetRow[] = [];
  placeRows(
    [
      { id: STATION.dodixie, loose: [[T.hammerhead2, 30]] },
      { id: STATION.yona, ships: [[T.catalyst, 'Quick Errand']], loose: [] },
    ],
    rows
  );
  return rows;
}

export const tobinFuel = { hangar: 14_000, bay: 0 };

export function tobinAssets(): AssetRow[] {
  nextId = 2_300_000_000;
  const rows: AssetRow[] = [];
  placeRows(
    [
      {
        id: STATION.oldManStar,
        ships: [[T.thanatos, 'Long Lamp Home']],
        loose: [[T.oxygen, tobinFuel.hangar]],
      },
      { id: STATION.jita, ships: [[T.rifter, 'Spare Cart']], loose: [] },
    ],
    rows
  );
  const thanatos = rows.find((r) => r.type_id === T.thanatos);
  if (thanatos && tobinFuel.bay > 0)
    rows.push(row(T.oxygen, tobinFuel.bay, thanatos.item_id, 'item', 'SpecializedFuelBay', false));
  return rows;
}

export function shipName(itemId: number): string | undefined {
  return SHIP_NAMES.get(itemId);
}

export const CHARACTERS = [ARDEN.id, MIRA.id, TOBIN.id];
