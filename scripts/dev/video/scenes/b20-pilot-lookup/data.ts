import { DAY_MS, HOUR_MS } from '../../../../../src/lib/age';

export const AT = Date.parse('2026-12-03T19:20:00Z');

export type Space = 'highsec' | 'lowsec' | 'nullsec';

export const SYSTEM = {
  nourvukaiken: 30001376,
  tunttaras: 30001379,
  isanamo: 30001389,
  ekura: 30001378,
  tama: 30002813,
  rancer: 30002718,
  sosan: 30002980,
  otela: 30000157,
  raravoss: 30003495,
  ahtila: 30045328,
  ichoriya: 30045329,
} as const;

const SPACE_SYSTEMS: Record<Space, readonly number[]> = {
  highsec: [SYSTEM.nourvukaiken, SYSTEM.tunttaras, SYSTEM.isanamo, SYSTEM.ekura],
  lowsec: [SYSTEM.tama, SYSTEM.rancer, SYSTEM.sosan],
  nullsec: [SYSTEM.otela, SYSTEM.raravoss, SYSTEM.ahtila, SYSTEM.ichoriya],
};

export interface Org {
  id: number;
  name: string;
  ticker: string;
  allianceId?: number;
}

export const EMBER: Org = {
  id: 98_000_031,
  name: 'Ember Covenant',
  ticker: 'EMBC',
  allianceId: 99_100_001,
};
export const ASHEN_PACT = { id: 99_100_001, name: 'Ashen Pact', ticker: 'ASHEN' };
export const PALE: Org = { id: 98_100_002, name: 'Pale Ledger Syndicate', ticker: 'PLDG' };
export const IRONVALE: Org = { id: 98_100_001, name: 'Ironvale Logistics', ticker: 'IVLL' };
export const SALTWIND: Org = { id: 98_000_041, name: 'Saltwind Yards', ticker: 'SWYD' };
export const COLDHARBOR: Org = { id: 98_100_003, name: 'Coldharbor Ventures', ticker: 'CHRB' };
export const WREN: Org = { id: 98_100_004, name: 'Wren Hollow Mining', ticker: 'WRNH' };

export const ORGS: readonly Org[] = [EMBER, PALE, IRONVALE, SALTWIND, COLDHARBOR, WREN];

export const TYPE = {
  sabre: 22_456,
  heretic: 22_452,
  hurricane: 24_702,
  vagabond: 11_999,
  drake: 24_698,
  caracal: 621,
  rifter: 587,
  retriever: 17_478,
  catalyst: 16_240,
  vexor: 626,
  cormorant: 16_238,
  hound: 12_034,
  stiletto: 11_198,
  thrasher: 16_242,
  gila: 17_715,
  myrmidon: 24_700,
  brutix: 16_229,
  harbinger: 24_696,
  oracle: 4_302,
  falcon: 11_957,
  scimitar: 11_978,
  phobos: 12_021,
  curse: 20_125,
  huginn: 11_961,
  orca: 28_606,
  combatProbe: 30_028,
  capsule: 670,
  howitzer: 2_969,
  warpScrambler: 448,
  web: 527,
  dcu: 2_048,
  gyro: 519,
  afterburner: 12_058,
  hml: 2_410,
  lse: 3_841,
  hardener: 2_281,
  bcs: 22_291,
  cdfe: 31_790,
  mar: 3_530,
  plate: 20_353,
  hail: 12_777,
  scourge: 209,
} as const;

export interface Pilot {
  id: number;
  name: string;
  org: Org;
  born: string;
  security: number;
}

export const VEX: Pilot = {
  id: 90_000_051,
  name: 'Vex Halloran',
  org: EMBER,
  born: '2019-02-23T14:05:00Z',
  security: -4.3,
};

export const NEAR_MATCHES: readonly Pilot[] = [
  {
    id: 90_000_052,
    name: 'Vexa Hallis',
    org: IRONVALE,
    born: '2023-06-11T09:30:00Z',
    security: 1.2,
  },
  { id: 90_000_053, name: 'Vex Halstrom', org: WREN, born: '2022-01-04T20:10:00Z', security: 0.3 },
];

export const FRIENDS: readonly Pilot[] = [
  {
    id: 90_000_021,
    name: 'Rhea Callisto',
    org: {
      id: 98_000_001,
      name: 'Halcyon Forge Industries',
      ticker: 'HFIND',
      allianceId: 99_000_001,
    },
    born: '2021-05-30T10:00:00Z',
    security: 2.4,
  },
  {
    id: 91_000_000,
    name: 'Aria Vance',
    org: {
      id: 98_000_001,
      name: 'Halcyon Forge Industries',
      ticker: 'HFIND',
      allianceId: 99_000_001,
    },
    born: '2020-11-02T21:00:00Z',
    security: 4.1,
  },
];

export interface LocalSpec {
  pilot: Pilot;
  high: number;
  low: number;
  null: number;
  older: number;
  ratio: number;
  solo: number;
}

const pilot = (id: number, name: string, org: Org, born: string, security: number): Pilot => ({
  id,
  name,
  org,
  born,
  security,
});

export const LOCAL: readonly LocalSpec[] = [
  {
    pilot: pilot(90_100_001, 'Marek Sundholm', PALE, '2018-08-12T12:00:00Z', -6.8),
    high: 6,
    low: 3,
    null: 0,
    older: 14,
    ratio: 84,
    solo: 22,
  },
  {
    pilot: pilot(90_100_002, 'Tessaly Orrin', PALE, '2024-04-02T16:20:00Z', -2.1),
    high: 3,
    low: 1,
    null: 0,
    older: 6,
    ratio: 71,
    solo: 9,
  },
  {
    pilot: pilot(90_100_003, 'Dov Kellerman', IRONVALE, '2022-09-17T08:45:00Z', -0.7),
    high: 1,
    low: 0,
    null: 0,
    older: 2,
    ratio: 40,
    solo: 1,
  },
  { pilot: VEX, high: 3, low: 6, null: 14, older: 30, ratio: 78, solo: 40 },
  {
    pilot: pilot(90_100_004, 'Nuala Brightwater', EMBER, '2021-03-05T19:30:00Z', -3.4),
    high: 0,
    low: 4,
    null: 9,
    older: 18,
    ratio: 66,
    solo: 12,
  },
  {
    pilot: pilot(90_100_005, 'Calder Voss', COLDHARBOR, '2020-12-24T22:10:00Z', 0.2),
    high: 0,
    low: 0,
    null: 4,
    older: 7,
    ratio: 52,
    solo: 3,
  },
  {
    pilot: pilot(90_100_006, 'Isolde Marchetti', SALTWIND, '2019-07-19T07:15:00Z', 3.1),
    high: 0,
    low: 0,
    null: 0,
    older: 0,
    ratio: 0,
    solo: 0,
  },
  {
    pilot: pilot(90_100_007, 'Bram Oakhaven', WREN, '2023-10-08T13:40:00Z', 1.9),
    high: 0,
    low: 0,
    null: 0,
    older: 0,
    ratio: 0,
    solo: 0,
  },
  {
    pilot: pilot(90_100_008, 'Sorrel Tanaka', IRONVALE, '2025-01-14T11:00:00Z', 0.0),
    high: 0,
    low: 0,
    null: 0,
    older: 0,
    ratio: 0,
    solo: 0,
  },
  {
    pilot: pilot(90_100_009, 'Keir Dunmore', SALTWIND, '2017-05-28T17:25:00Z', 4.5),
    high: 0,
    low: 0,
    null: 0,
    older: 1,
    ratio: 12,
    solo: 0,
  },
];

export const LOCAL_NAMES: readonly string[] = [
  ...LOCAL.map((spec) => spec.pilot.name),
  ...FRIENDS.map((friend) => friend.name),
];

export const VICTIMS: readonly Pilot[] = [
  pilot(90_200_001, 'Orsolya Fenn', SALTWIND, '2022-02-02T10:00:00Z', 1.0),
  pilot(90_200_002, 'Hadrian Vale', IRONVALE, '2021-06-09T10:00:00Z', 0.5),
  pilot(90_200_003, 'Pip Lanternwick', WREN, '2024-08-21T10:00:00Z', 2.2),
  pilot(90_200_004, 'Torvald Greaves', COLDHARBOR, '2020-01-30T10:00:00Z', -0.4),
  pilot(90_200_005, 'Yselle Ravenscroft', PALE, '2019-11-11T10:00:00Z', 0.9),
  pilot(90_200_006, 'Mattias Quill', SALTWIND, '2023-03-14T10:00:00Z', 1.7),
  pilot(90_200_007, 'Odalys Thorne', IRONVALE, '2022-12-01T10:00:00Z', 0.1),
  pilot(90_200_008, 'Fenwick Crane', WREN, '2018-04-19T10:00:00Z', 3.3),
];

export const GANG_MATES: readonly Pilot[] = [
  pilot(90_300_001, 'Soren Ashgrove', EMBER, '2020-05-05T10:00:00Z', -2.0),
  pilot(90_300_002, 'Lysandra Pike', EMBER, '2021-09-09T10:00:00Z', -1.1),
  pilot(90_300_003, 'Corvin Hale', EMBER, '2022-07-07T10:00:00Z', -3.0),
];

export const ALL_PILOTS: readonly Pilot[] = [
  VEX,
  ...NEAR_MATCHES,
  ...FRIENDS,
  ...LOCAL.map((spec) => spec.pilot),
  ...VICTIMS,
  ...GANG_MATES,
];

export const hashOf = (killId: number): string =>
  (killId * 2654435761).toString(16).padStart(8, '0').repeat(5).slice(0, 40);

interface FitItem {
  item_type_id: number;
  flag: number;
  quantity_destroyed?: number;
  quantity_dropped?: number;
  singleton: number;
}

const item = (typeId: number, flag: number, dropped = false, quantity = 1): FitItem => ({
  item_type_id: typeId,
  flag,
  ...(dropped ? { quantity_dropped: quantity } : { quantity_destroyed: quantity }),
  singleton: 0,
});

const repeated = (typeId: number, first: number, count: number, dropped = false): FitItem[] =>
  Array.from({ length: count }, (_, i) => item(typeId, first + i, dropped && i % 2 === 1));

export const MISSILE_SHIELD_FIT: FitItem[] = [
  ...repeated(TYPE.hml, 27, 5),
  ...repeated(TYPE.lse, 19, 2),
  item(TYPE.hardener, 21),
  item(TYPE.dcu, 11),
  ...repeated(TYPE.bcs, 12, 2, true),
  ...repeated(TYPE.cdfe, 92, 3),
  item(TYPE.scourge, 5, true, 420),
];

export const GUN_ARMOR_FIT: FitItem[] = [
  ...repeated(TYPE.howitzer, 27, 4),
  item(TYPE.warpScrambler, 19),
  item(TYPE.afterburner, 20),
  item(TYPE.mar, 11),
  item(TYPE.plate, 12),
  item(TYPE.dcu, 13, true),
  item(TYPE.hail, 5, true, 800),
];

export const HURRICANE_LOSS_FIT: FitItem[] = [
  ...repeated(TYPE.howitzer, 27, 5),
  item(TYPE.afterburner, 19),
  item(TYPE.warpScrambler, 20),
  item(TYPE.web, 21, true),
  item(TYPE.dcu, 11),
  ...repeated(TYPE.gyro, 12, 3, true),
  item(TYPE.hail, 5, true, 1200),
];

const VICTIM_SHIPS: readonly { type: number; fit: FitItem[]; value: number }[] = [
  { type: TYPE.drake, fit: MISSILE_SHIELD_FIT, value: 61_400_000 },
  { type: TYPE.caracal, fit: MISSILE_SHIELD_FIT, value: 38_900_000 },
  { type: TYPE.myrmidon, fit: GUN_ARMOR_FIT, value: 74_200_000 },
  { type: TYPE.brutix, fit: GUN_ARMOR_FIT, value: 88_700_000 },
  { type: TYPE.harbinger, fit: GUN_ARMOR_FIT, value: 69_300_000 },
  { type: TYPE.vexor, fit: GUN_ARMOR_FIT, value: 42_100_000 },
  { type: TYPE.rifter, fit: GUN_ARMOR_FIT, value: 7_800_000 },
  { type: TYPE.catalyst, fit: [], value: 4_600_000 },
  { type: TYPE.retriever, fit: [], value: 31_800_000 },
  { type: TYPE.hound, fit: GUN_ARMOR_FIT, value: 14_500_000 },
  { type: TYPE.gila, fit: MISSILE_SHIELD_FIT, value: 224_000_000 },
  { type: TYPE.orca, fit: [], value: 891_000_000 },
];

const VEX_HULLS = [TYPE.hurricane, TYPE.sabre, TYPE.heretic, TYPE.vagabond, TYPE.hurricane];

const stamp = (ms: number): string => new Date(ms).toISOString().replace('.000Z', 'Z');

interface BuiltKill {
  killmail_id: number;
  killmail_time: string;
  solar_system_id: number;
  victim: Record<string, unknown>;
  attackers: Record<string, unknown>[];
  zkb: Record<string, unknown>;
}

function attackerRows(
  pilotId: number,
  org: Org,
  ship: number,
  mates: number
): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [
    {
      character_id: pilotId,
      corporation_id: org.id,
      ship_type_id: ship,
      weapon_type_id: TYPE.howitzer,
      damage_done: 900 + (pilotId % 700),
      final_blow: true,
    },
  ];
  for (let i = 0; i < mates; i += 1) {
    const mate = GANG_MATES[i % GANG_MATES.length]!;
    rows.push({
      character_id: mate.id,
      corporation_id: mate.org.id,
      ship_type_id: VEX_HULLS[(i + 1) % VEX_HULLS.length],
      weapon_type_id: TYPE.howitzer,
      damage_done: 400 + i * 130,
      final_blow: false,
    });
  }
  return rows;
}

const idAt = (ageMs: number, pilotId: number): number =>
  131_000_000 - Math.round(ageMs / (HOUR_MS / 4)) * 100 + (pilotId % 100);

export function killsOf(spec: LocalSpec): BuiltKill[] {
  const out: BuiltKill[] = [];
  const plan: Space[] = [
    ...Array<Space>(spec.high).fill('highsec'),
    ...Array<Space>(spec.low).fill('lowsec'),
    ...Array<Space>(spec.null).fill('nullsec'),
  ];
  const total = plan.length + spec.older;
  for (let i = 0; i < total; i += 1) {
    const recent = i < plan.length;
    const space: Space = recent ? plan[i]! : (['nullsec', 'lowsec', 'nullsec'] as const)[i % 3]!;
    const age = recent
      ? (1 + ((i * 37) % 26)) * DAY_MS + ((i * 5) % 17) * HOUR_MS
      : (34 + (((i - plan.length) * 7) % 140)) * DAY_MS + ((i * 3) % 19) * HOUR_MS;
    const victimShip = VICTIM_SHIPS[(i + spec.pilot.id) % VICTIM_SHIPS.length]!;
    const victim = VICTIMS[(i + spec.pilot.id) % VICTIMS.length]!;
    const systems = SPACE_SYSTEMS[space];
    const id = idAt(age, spec.pilot.id);
    const mates = spec.solo > 20 && i % 3 === 0 ? 0 : 1 + (i % 4);
    const own = VEX_HULLS[(i + spec.pilot.id) % VEX_HULLS.length]!;
    out.push({
      killmail_id: id,
      killmail_time: stamp(AT - age),
      solar_system_id: systems[(i + spec.pilot.id) % systems.length]!,
      victim: {
        character_id: victim.id,
        corporation_id: victim.org.id,
        ship_type_id: victimShip.type,
        items: victimShip.fit,
        damage_taken: 1800,
      },
      attackers: attackerRows(spec.pilot.id, spec.pilot.org, own, mates),
      zkb: {
        hash: hashOf(id),
        totalValue: victimShip.value,
        labels: [`loc:${space}`, mates === 0 ? 'solo' : 'pvp'],
        npc: false,
        solo: mates === 0,
        points: 10,
      },
    });
  }
  return out.sort((a, b) => b.killmail_id - a.killmail_id);
}

export function lossesOf(spec: LocalSpec): BuiltKill[] {
  if (spec.pilot.id !== VEX.id) return [];
  const ages = [3.2, 19, 41, 77];
  const ships = [TYPE.hurricane, TYPE.sabre, TYPE.heretic, TYPE.hurricane];
  const spaces: Space[] = ['nullsec', 'lowsec', 'nullsec', 'lowsec'];
  return ages.map((days, i) => {
    const id = idAt(days * DAY_MS + 4 * HOUR_MS, spec.pilot.id) + 1;
    return {
      killmail_id: id,
      killmail_time: stamp(AT - days * DAY_MS - 4 * HOUR_MS),
      solar_system_id: SPACE_SYSTEMS[spaces[i]!][i % SPACE_SYSTEMS[spaces[i]!].length]!,
      victim: {
        character_id: spec.pilot.id,
        corporation_id: spec.pilot.org.id,
        ship_type_id: ships[i]!,
        items: HURRICANE_LOSS_FIT,
        damage_taken: 5200,
      },
      attackers: [
        {
          character_id: VICTIMS[(i + 3) % VICTIMS.length]!.id,
          corporation_id: VICTIMS[(i + 3) % VICTIMS.length]!.org.id,
          ship_type_id: TYPE.myrmidon,
          weapon_type_id: TYPE.howitzer,
          damage_done: 5200,
          final_blow: true,
        },
      ],
      zkb: {
        hash: hashOf(id),
        totalValue: [118_000_000, 96_500_000, 142_000_000, 109_000_000][i],
        labels: [`loc:${spaces[i]}`, 'pvp'],
        npc: false,
        solo: false,
        points: 10,
      },
    };
  });
}

export function statsOf(spec: LocalSpec): Record<string, unknown> {
  const recent = spec.high + spec.low + spec.null;
  const kills = (recent + spec.older) * (spec.pilot.id === VEX.id ? 24 : 9) + 11;
  const losses = Math.round(kills * (1 - spec.ratio / 100) * 0.9) + 3;
  return {
    shipsDestroyed: kills,
    shipsLost: losses,
    iskDestroyed: kills * 61_000_000,
    iskLost: losses * 74_000_000,
    soloKills: spec.solo * 11,
    dangerRatio: spec.ratio,
    gangRatio: 100 - Math.min(90, spec.solo * 2),
    topAllTime: [
      {
        type: 'ship',
        data: [
          { shipTypeID: TYPE.hurricane, kills: Math.round(kills * 0.34) },
          { shipTypeID: TYPE.sabre, kills: Math.round(kills * 0.22) },
          { shipTypeID: TYPE.heretic, kills: Math.round(kills * 0.17) },
          { shipTypeID: TYPE.vagabond, kills: Math.round(kills * 0.09) },
          { shipTypeID: TYPE.harbinger, kills: Math.round(kills * 0.05) },
        ],
      },
    ],
    info: { id: spec.pilot.id, name: spec.pilot.name },
  };
}

export const DSCAN_ROWS: readonly (readonly [number, string, string])[] = [
  [TYPE.sabre, 'Sabre', '7 km'],
  [TYPE.sabre, 'Sabre', '14 km'],
  [TYPE.heretic, 'Heretic', '22 km'],
  [TYPE.hurricane, 'Hurricane', '31 km'],
  [TYPE.hurricane, 'Hurricane', '33 km'],
  [TYPE.hurricane, 'Hurricane', '38 km'],
  [TYPE.hurricane, 'Hurricane', '41 km'],
  [TYPE.vagabond, 'Vagabond', '58 km'],
  [TYPE.curse, 'Curse', '1.4 AU'],
  [TYPE.huginn, 'Huginn', '2.1 AU'],
  [TYPE.falcon, 'Falcon', '0.8 AU'],
  [TYPE.scimitar, 'Scimitar', '46 km'],
  [TYPE.combatProbe, 'Combat Scanner Probe I', '4.6 AU'],
  [TYPE.combatProbe, 'Combat Scanner Probe I', '4.6 AU'],
  [TYPE.combatProbe, 'Combat Scanner Probe I', '4.7 AU'],
  [TYPE.combatProbe, 'Combat Scanner Probe I', '4.7 AU'],
  [TYPE.combatProbe, 'Combat Scanner Probe I', '4.6 AU'],
  [TYPE.combatProbe, 'Combat Scanner Probe I', '4.8 AU'],
];

export const dscanText = (): string =>
  DSCAN_ROWS.map(([id, name, distance]) => `${id}\t${name}\t${name}\t${distance}`).join('\n');

export const localText = (): string => LOCAL_NAMES.join('\n');

export const ageYears = (born: string): number =>
  Math.floor((AT - Date.parse(born)) / (365.25 * DAY_MS));
