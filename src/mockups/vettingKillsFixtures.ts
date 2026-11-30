import { DAY_MS } from '@/lib/age';
import { READ_AT } from './vettingRawDataFixtures';

export const OUR_CORP = 'Brass Cartel';
export const OUR_ALLIANCE = 'Cobalt Accord';

export type KillFlagId = 'killedOurs' | 'killedByOurs' | 'flewWithWatchlist';

export interface KillFlagRef {
  id: KillFlagId;
  title: string;
  severity: 'critical' | 'warning';
}

export const FLAG_KILLED_OURS: KillFlagRef = {
  id: 'killedOurs',
  title: 'Killed our members',
  severity: 'critical',
};
export const FLAG_KILLED_BY_OURS: KillFlagRef = {
  id: 'killedByOurs',
  title: 'Lost a ship to our members',
  severity: 'warning',
};
export const FLAG_WATCHLIST: KillFlagRef = {
  id: 'flewWithWatchlist',
  title: 'Flew with the watchlist',
  severity: 'warning',
};

export interface KillRow {
  key: string;
  characterId: number;
  at: string;
  side: 'Kill' | 'Loss';
  ship: string;
  system: string;
  security: string;
  otherName: string;
  otherCorporation: string;
  otherAlliance: string | null;
  value: number;
  ours: 'corporation' | 'alliance' | null;
  flag?: KillFlagRef;
}

const TAMSIN = 2118000001;
const MIRA = 2118000002;
const VELL_HAULING = 2118000003;

const daysAgo = (days: number): string => new Date(READ_AT - days * DAY_MS).toISOString();

type Seed = Omit<KillRow, 'key' | 'at'> & { days: number };

const SEEDS: Seed[] = [
  {
    days: 9,
    characterId: TAMSIN,
    side: 'Kill',
    ship: 'Loki',
    system: 'Hjortnes',
    security: '0.0',
    otherName: 'Dax Ferron',
    otherCorporation: OUR_CORP,
    otherAlliance: OUR_ALLIANCE,
    value: 612_400_000,
    ours: 'corporation',
    flag: FLAG_KILLED_OURS,
  },
  {
    days: 3,
    characterId: TAMSIN,
    side: 'Kill',
    ship: 'Sabre',
    system: 'Ardar',
    security: '-0.4',
    otherName: 'Ilsa Quen',
    otherCorporation: 'Tin Lantern Salvage',
    otherAlliance: null,
    value: 48_100_000,
    ours: null,
  },
  {
    days: 14,
    characterId: TAMSIN,
    side: 'Kill',
    ship: 'Loki',
    system: 'Hjortnes',
    security: '0.0',
    otherName: 'Pell Marrow',
    otherCorporation: 'Ninth Hour Haulage',
    otherAlliance: OUR_ALLIANCE,
    value: 301_700_000,
    ours: 'alliance',
    flag: FLAG_KILLED_OURS,
  },
  {
    days: 21,
    characterId: MIRA,
    side: 'Kill',
    ship: 'Hurricane',
    system: 'Ardar',
    security: '-0.4',
    otherName: 'Corvin Hale',
    otherCorporation: 'Black Kite Syndicate',
    otherAlliance: null,
    value: 132_900_000,
    ours: null,
  },
  {
    days: 27,
    characterId: TAMSIN,
    side: 'Loss',
    ship: 'Loki',
    system: 'Hjortnes',
    security: '0.0',
    otherName: 'Rue Alder',
    otherCorporation: OUR_CORP,
    otherAlliance: OUR_ALLIANCE,
    value: 588_000_000,
    ours: 'corporation',
    flag: FLAG_KILLED_BY_OURS,
  },
  {
    days: 41,
    characterId: TAMSIN,
    side: 'Kill',
    ship: 'Svipul',
    system: 'Ardar',
    security: '-0.4',
    otherName: 'Hale Voss',
    otherCorporation: 'Quiet Harbor Freight',
    otherAlliance: null,
    value: 61_300_000,
    ours: null,
    flag: FLAG_WATCHLIST,
  },
  {
    days: 52,
    characterId: MIRA,
    side: 'Loss',
    ship: 'Hurricane',
    system: 'Tama',
    security: '0.3',
    otherName: 'Nox Verrin',
    otherCorporation: 'Gallows Pact',
    otherAlliance: null,
    value: 94_200_000,
    ours: null,
  },
  {
    days: 58,
    characterId: TAMSIN,
    side: 'Kill',
    ship: 'Sabre',
    system: 'Ardar',
    security: '-0.4',
    otherName: 'Teo Marsh',
    otherCorporation: 'Black Kite Syndicate',
    otherAlliance: null,
    value: 52_900_000,
    ours: null,
    flag: FLAG_WATCHLIST,
  },
  {
    days: 74,
    characterId: VELL_HAULING,
    side: 'Loss',
    ship: 'Charon',
    system: 'Uedama',
    security: '0.5',
    otherName: 'Gorm Ashe',
    otherCorporation: 'Tin Lantern Salvage',
    otherAlliance: null,
    value: 1_204_000_000,
    ours: null,
  },
  {
    days: 88,
    characterId: TAMSIN,
    side: 'Kill',
    ship: 'Loki',
    system: 'Hjortnes',
    security: '0.0',
    otherName: 'Vera Lindqvist',
    otherCorporation: OUR_CORP,
    otherAlliance: OUR_ALLIANCE,
    value: 744_800_000,
    ours: 'corporation',
    flag: FLAG_KILLED_OURS,
  },
  {
    days: 102,
    characterId: MIRA,
    side: 'Kill',
    ship: 'Catalyst',
    system: 'Aufay',
    security: '0.5',
    otherName: 'Sol Penrose',
    otherCorporation: 'Rook & Sons',
    otherAlliance: null,
    value: 2_100_000,
    ours: null,
  },
  {
    days: 131,
    characterId: TAMSIN,
    side: 'Loss',
    ship: 'Sabre',
    system: 'Ardar',
    security: '-0.4',
    otherName: 'Ilsa Quen',
    otherCorporation: 'Tin Lantern Salvage',
    otherAlliance: null,
    value: 44_700_000,
    ours: null,
  },
  {
    days: 166,
    characterId: TAMSIN,
    side: 'Kill',
    ship: 'Hurricane',
    system: 'Tama',
    security: '0.3',
    otherName: 'Nox Verrin',
    otherCorporation: 'Gallows Pact',
    otherAlliance: null,
    value: 118_000_000,
    ours: null,
  },
  {
    days: 201,
    characterId: VELL_HAULING,
    side: 'Kill',
    ship: 'Venture',
    system: 'Aufay',
    security: '0.5',
    otherName: 'Pia Calder',
    otherCorporation: 'Rook & Sons',
    otherAlliance: null,
    value: 4_600_000,
    ours: null,
  },
  {
    days: 244,
    characterId: MIRA,
    side: 'Loss',
    ship: 'Thrasher',
    system: 'Ardar',
    security: '-0.4',
    otherName: 'Corvin Hale',
    otherCorporation: 'Black Kite Syndicate',
    otherAlliance: null,
    value: 11_800_000,
    ours: null,
  },
  {
    days: 312,
    characterId: TAMSIN,
    side: 'Kill',
    ship: 'Sabre',
    system: 'Hjortnes',
    security: '0.0',
    otherName: 'Anselm Roe',
    otherCorporation: 'Tin Lantern Salvage',
    otherAlliance: null,
    value: 39_100_000,
    ours: null,
  },
];

export const KILL_ROWS: KillRow[] = SEEDS.map(({ days, ...row }, index) => ({
  ...row,
  key: `kill-${index}`,
  at: daysAgo(days),
})).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

export const KILL_TOTALS = {
  kills: 142,
  losses: 37,
  iskDestroyed: 18_400_000_000,
  iskLost: 4_100_000_000,
  lastActive: '3 days ago',
  solo: 0.12,
  window: 'the last 12 months',
};

export const TOP_SHIPS: { name: string; flown: number }[] = [
  { name: 'Loki', flown: 41 },
  { name: 'Sabre', flown: 33 },
  { name: 'Hurricane', flown: 24 },
  { name: 'Svipul', flown: 12 },
];

export const TOP_SYSTEMS: { name: string; where: string; count: number }[] = [
  { name: 'Ardar', where: 'Black Rise · 0.0 to -0.4', count: 58 },
  { name: 'Hjortnes', where: 'Insmother · 0.0', count: 44 },
  { name: 'Tama', where: 'The Citadel · 0.3', count: 19 },
];
