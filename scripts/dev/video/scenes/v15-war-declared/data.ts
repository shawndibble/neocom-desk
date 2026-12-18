import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../../../src/lib/age';
import { ARDEN, MIRA, TOBIN, CORPORATION, STATIONS, SYSTEMS } from '../../world/cast';
import type { StoredWar } from '../../../../../src/engine/wars';

export const T0 = Date.UTC(2026, 11, 4, 20, 0, 0);

export type Phase = 'declared' | 'route' | 'wait' | 'live' | 'tally' | 'vetting';

export const PHASE_AT: Record<Phase, number> = {
  declared: T0 + 18 * MINUTE_MS + 10_000,
  route: T0 + 90 * MINUTE_MS,
  wait: T0 + 150 * MINUTE_MS,
  live: T0 + DAY_MS + HOUR_MS,
  tally: T0 + 4 * DAY_MS,
  vetting: T0 + 12 * DAY_MS,
};

export const SYS = {
  badivefi: 30_003_888,
  amarr: SYSTEMS.amarr,
  ashab: 30_003_491,
  khanidPrime: 30_003_863,
  kihtaled: 30_003_860,
  efa: 30_003_892,
  nourbal: 30_003_884,
  hostni: 30_001_690,
} as const;

export const STATION = {
  badivefi: 60_013_981,
  amarr: STATIONS.amarr,
  ashab: 60_008_875,
} as const;

export const SHIP = {
  mastodon: 12_747,
  procurer: 17_480,
  retriever: 17_478,
  venture: 32_880,
  thrasher: 16_242,
  catalyst: 16_240,
  tornado: 4_310,
  coercer: 16_236,
  hulk: 22_544,
  covetor: 17_476,
  iteron: 657,
  badger: 648,
  rifter: 587,
  capsule: 670,
} as const;

export const HFIND = {
  id: CORPORATION.id,
  name: CORPORATION.name,
  ticker: CORPORATION.ticker,
  ceoId: 91_000_000,
  ceoName: 'Aria Vance',
} as const;

export const ASHFALL = { id: 98_100_001, name: 'Ashfall Syndicate', ticker: 'ASHF' } as const;
export const ITHC = { id: 99_100_001, name: 'Iron Tithe Compact', ticker: 'ITHC' } as const;
export const IMPERIAL_ACADEMY = { id: 1_000_166, name: 'Imperial Academy', ticker: 'IAC' } as const;
export const SCHOOL_OF_APPLIED_KNOWLEDGE = {
  id: 1_000_044,
  name: 'School of Applied Knowledge',
  ticker: 'SAK',
} as const;

export interface Org {
  id: number;
  name: string;
  ticker: string;
  allianceId?: number;
  memberCount?: number;
  foundedDaysAgo?: number;
  ceoId?: number;
  homeStationId?: number;
}

export const CORPS: readonly Org[] = [
  {
    ...ASHFALL,
    allianceId: ITHC.id,
    memberCount: 31,
    foundedDaysAgo: 2_230,
    ceoId: 95_100_001,
    homeStationId: STATION.ashab,
  },
  {
    id: 98_100_002,
    name: 'Cinder Writ',
    ticker: 'CNDW',
    allianceId: ITHC.id,
    memberCount: 24,
    foundedDaysAgo: 1_700,
  },
  {
    id: 98_100_003,
    name: 'Grey Toll Company',
    ticker: 'GRYT',
    allianceId: ITHC.id,
    memberCount: 19,
    foundedDaysAgo: 1_420,
  },
  {
    id: 98_100_004,
    name: 'Hollow Verdict',
    ticker: 'HOLV',
    allianceId: ITHC.id,
    memberCount: 14,
    foundedDaysAgo: 980,
  },
  {
    id: 98_100_005,
    name: 'Black Tally',
    ticker: 'BLKT',
    allianceId: ITHC.id,
    memberCount: 11,
    foundedDaysAgo: 640,
  },
  { id: 98_100_101, name: 'Red Ledger Contractors', ticker: 'RLC', memberCount: 9 },
  { id: 98_100_102, name: 'Sixth Bell', ticker: 'SXB', memberCount: 6 },
  { id: 98_100_103, name: 'Tallowmark Security', ticker: 'TMS', memberCount: 12 },
  { id: 98_100_104, name: 'Cold Harbor Hirelings', ticker: 'CHH', memberCount: 7 },
  {
    id: 98_200_001,
    name: 'Domain Freight Cooperative',
    ticker: 'DOFR',
    allianceId: 99_200_001,
    memberCount: 41,
  },
  {
    id: 98_200_002,
    name: 'Oris Market Guild',
    ticker: 'OMG',
    allianceId: 99_200_001,
    memberCount: 28,
  },
  { id: 98_200_003, name: 'Sarum Salvage Works', ticker: 'SARS', memberCount: 17 },
  { id: 98_200_004, name: 'Quiet Harbor Logistics', ticker: 'QHL', memberCount: 22 },
  { id: 98_200_005, name: 'Lantern Row Traders', ticker: 'LRT', memberCount: 8 },
  { id: 98_200_006, name: 'Brightwater Mercantile', ticker: 'BWM', memberCount: 13 },
];

export const ALLIANCES: readonly Org[] = [
  { ...ITHC, memberCount: 142, foundedDaysAgo: 1_900, ceoId: 98_100_001 },
  { id: 99_200_001, name: 'Amarr Merchants Union', ticker: 'AMU', memberCount: 69 },
];

export interface Person {
  id: number;
  name: string;
  corpId: number;
  history?: readonly (readonly [corpId: number, startedDaysAgo: number])[];
  birthdayDaysAgo?: number;
}

export const KORVIN: Person = {
  id: 95_100_001,
  name: 'Korvin Drask',
  corpId: ASHFALL.id,
  birthdayDaysAgo: 2_300,
  history: [
    [IMPERIAL_ACADEMY.id, 2_300],
    [98_100_101, 1_090],
    [98_100_102, 850],
    [98_100_104, 620],
    [98_100_103, 450],
    [ASHFALL.id, 270],
  ],
};
export const SABLE: Person = {
  id: 95_100_002,
  name: 'Sable Mott',
  corpId: ASHFALL.id,
  birthdayDaysAgo: 1_480,
  history: [
    [IMPERIAL_ACADEMY.id, 1_480],
    [ASHFALL.id, 1_300],
  ],
};
export const VESNA: Person = { id: 95_100_003, name: 'Vesna Calloway', corpId: ASHFALL.id };
export const DUNMORE: Person = { id: 95_100_004, name: 'Dunmore Pike', corpId: ASHFALL.id };
export const RAVEL: Person = { id: 95_100_005, name: 'Ravel Ostrow', corpId: 98_100_002 };
export const TAMSIN: Person = { id: 95_100_006, name: 'Tamsin Quill', corpId: 98_100_002 };
export const HALE: Person = { id: 95_100_007, name: 'Hale Bracken', corpId: 98_100_003 };

export const NELL: Person = {
  id: 95_300_001,
  name: 'Nell Harrow',
  corpId: IMPERIAL_ACADEMY.id,
  birthdayDaysAgo: 410,
  history: [
    [SCHOOL_OF_APPLIED_KNOWLEDGE.id, 410],
    [IMPERIAL_ACADEMY.id, 395],
  ],
};

const NEUTRAL_ROWS: readonly (readonly [number, string, number])[] = [
  [95_200_001, 'Isolde Marchetti', 98_200_001],
  [95_200_002, 'Pavel Ruzicka', 98_200_001],
  [95_200_003, 'Lucan Thorvald', 98_200_002],
  [95_200_004, 'Odalys Venn', 98_200_003],
  [95_200_005, 'Brecken Hale', 98_200_003],
  [95_200_006, 'Tavish Orrin', 98_200_003],
  [95_200_007, 'Maren Delacroix', 98_200_004],
  [95_200_008, 'Kestrel Wynn', 98_200_004],
  [95_200_009, 'Pip Calder', IMPERIAL_ACADEMY.id],
  [95_200_010, 'Juni Varga', IMPERIAL_ACADEMY.id],
  [95_200_011, 'Teo Marsh', IMPERIAL_ACADEMY.id],
  [95_200_012, 'Wren Alder', 1_000_165],
  [95_200_013, 'Corvus Bell', 1_000_023],
  [95_200_014, 'Nadia Okafor', 1_000_066],
  [95_200_015, 'Dax Pemberton', 98_200_005],
  [95_200_016, 'Selene Auberon', 98_200_006],
  [95_200_017, 'Rowan Tessier', 1_000_067],
  [95_200_018, 'Quill Merrow', 1_000_064],
];
export const NEUTRALS: readonly Person[] = NEUTRAL_ROWS.map(([id, name, corpId]) => ({
  id,
  name,
  corpId,
}));

export const AMARR_LOCAL: readonly Person[] = [
  KORVIN,
  NEUTRALS[0]!,
  NEUTRALS[3]!,
  SABLE,
  NEUTRALS[8]!,
  RAVEL,
  NEUTRALS[1]!,
  NEUTRALS[12]!,
  VESNA,
  NEUTRALS[4]!,
  NEUTRALS[6]!,
  NEUTRALS[9]!,
  HALE,
  NEUTRALS[14]!,
  NEUTRALS[2]!,
  NEUTRALS[10]!,
  DUNMORE,
  NEUTRALS[5]!,
  NEUTRALS[16]!,
  NEUTRALS[7]!,
  TAMSIN,
  NEUTRALS[11]!,
  NEUTRALS[13]!,
  NEUTRALS[15]!,
  NEUTRALS[17]!,
];

export const PEOPLE: readonly Person[] = [
  KORVIN,
  SABLE,
  VESNA,
  DUNMORE,
  RAVEL,
  TAMSIN,
  HALE,
  NELL,
  ...NEUTRALS,
];

export const WAR_ID = 612_004_118;
export const WAR_HQ = 'Ashab - Ashfall Forward Post';

export const MIRA_KILL = {
  id: 131_204_551,
  at: T0 + DAY_MS + 18 * HOUR_MS,
  value: 47_800_000,
};
export const RETRIEVER_LOSS = { id: 131_233_907, at: T0 + 3 * DAY_MS + 2 * HOUR_MS };
export const THRASHER_KILL = { id: 131_219_340, at: T0 + 2 * DAY_MS + 3 * HOUR_MS };
export const CORP_MEMBER_RETRIEVER = 90_000_031;

export function warFor(phase: Phase): StoredWar {
  const tally = phase === 'tally' || phase === 'vetting';
  return {
    id: WAR_ID,
    declared: T0,
    started: T0 + DAY_MS,
    ...(phase === 'vetting' ? { finished: T0 + 7 * DAY_MS } : {}),
    mutual: false,
    openForAllies: false,
    aggressor: {
      corporationId: ASHFALL.id,
      iskDestroyed: tally ? 64_300_000 : 0,
      shipsKilled: tally ? 2 : 0,
    },
    defender: {
      corporationId: HFIND.id,
      iskDestroyed: tally ? 11_900_000 : 0,
      shipsKilled: tally ? 1 : 0,
    },
    allies: [],
  };
}

export const WAR_NOTICE = {
  id: `war-declared-${WAR_ID}`,
  characterId: ARDEN.id,
  eventId: 'eveNotification',
  eveType: 'WarDeclared',
  title: 'War declared',
  body: `${ARDEN.name}: ${ASHFALL.name} has declared war. War HQ: ${WAR_HQ}.`,
  firedAt: T0 + 4_000,
};

export const CAST_LOCATION = {
  [ARDEN.id]: { systemId: SYS.badivefi, stationId: STATION.badivefi },
  [MIRA.id]: { systemId: SYS.badivefi, stationId: STATION.badivefi },
  [TOBIN.id]: { systemId: SYS.badivefi, stationId: STATION.badivefi },
} as const;

export function tobinPlace(phase: Phase): { systemId: number; stationId: number } {
  return phase === 'declared' || phase === 'route' || phase === 'wait'
    ? { systemId: SYS.badivefi, stationId: STATION.badivefi }
    : { systemId: SYS.amarr, stationId: STATION.amarr };
}

export function tobinShip(phase: Phase): number {
  return phase === 'declared' || phase === 'route' || phase === 'wait'
    ? SHIP.mastodon
    : SHIP.iteron;
}
