import { readFileSync } from 'node:fs';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../../../src/lib/age';
import { utcDay } from '../../../../../src/engine/localDay';
import { ARDEN, MIRA, TOBIN, STATIONS, SYSTEMS } from '../../world/cast';
import { BASE_PRICE, T } from '../../world/catalog';
import { sceneClock } from '../../world/clock';

export const NOW = Date.UTC(2026, 10, 29, 20, 0, 0);
export const clock = sceneClock(NOW);
export const DAY0 = Math.floor(NOW / DAY_MS) * DAY_MS;
export const dayStartMs = (daysAgo: number): number => DAY0 - daysAgo * DAY_MS;
export const dayKey = (daysAgo: number): string => utcDay(dayStartMs(daysAgo));
export const TUESDAY = 5;
export const JOURNAL_DAYS = 60;
export const SNAPSHOT_DAYS = 90;
export const GAP_DAYS = [19, 18, 17, 16] as const;

export const KHANID_PRIME = {
  stationId: 60_013_825,
  systemId: 30_003_863,
  regionId: 10_000_049,
  name: 'Khanid Prime 5 - Moon 1 - Khanid Innovation Factory',
  system: 'Khanid Prime',
} as const;
export const AMARR = {
  stationId: STATIONS.amarr,
  systemId: SYSTEMS.amarr,
  regionId: 10_000_043,
  name: 'Amarr VIII (Oris) - Emperor Family Academy',
  system: 'Amarr',
} as const;

export const NPC_CORP = {
  khanidInnovation: { id: 1_000_151, name: 'Khanid Innovation' },
  bloodRaiders: { id: 1_000_134, name: 'Blood Raiders' },
} as const;
export const FACTION = {
  amarr: { id: 500_003, name: 'Amarr Empire' },
  khanid: { id: 500_008, name: 'Khanid Kingdom' },
  bloodRaider: { id: 500_012, name: 'Blood Raider Covenant' },
} as const;
export const AGENT = {
  ahtamaa: { id: 3_015_991, name: 'Ahtamaa Visken' },
  katitera: { id: 3_015_995, name: 'Katitera Ongrik' },
  palephia: { id: 3_017_704, name: 'Palephia Nurreuka' },
} as const;
export const CORP_ID = 98_000_001;
export const CONCORD_ID = 1_000_125;
export const SCC_ID = 1_000_132;
export const EMPEROR_ID = 1_000_086;
export const KHANID_CORP_ID = 1_000_151;

export const TT = {
  drake: T.drake,
  raven: 638,
  hml2: T.heavyMissileLauncherII,
  cml2: 19739,
  lse2: T.largeShieldExtenderII,
  mshII: 2281,
  bcs2: T.ballisticControlII,
  dcu2: T.damageControlII,
  mcdfe2: 31796,
  lcdfe2: 26448,
  lcdfp2: 26450,
  sensorBooster2: 1952,
  warpScrambler2: 448,
  nanofiber2: 2605,
  scourgeFuryHM: 2629,
  scourgeFuryCM: 24533,
  amarrMwd: T.mwd50II,
  plex: 44_992,
} as const;

export const NPC_SHIP_TYPES = [
  { id: 910_001, groupId: 557, name: 'Blood Cultist Frigate' },
  { id: 910_002, groupId: 555, name: 'Blood Priest Cruiser' },
  { id: 910_003, groupId: 556, name: 'Blood Raider Battleship' },
  { id: 910_004, groupId: 578, name: 'Blood Raider Battlecruiser' },
] as const;

export const PRICE_OVERRIDES: Record<number, number> = {
  [TT.drake]: 24_600_000,
  [TT.raven]: 188_000_000,
  [TT.cml2]: 2_380_000,
  [TT.hml2]: 1_020_000,
  [TT.lse2]: 4_150_000,
  [TT.mshII]: 345_000,
  [TT.bcs2]: 1_240_000,
  [TT.dcu2]: 548_000,
  [TT.mcdfe2]: 640_000,
  [TT.lcdfe2]: 1_320_000,
  [TT.lcdfp2]: 905_000,
  [TT.sensorBooster2]: 410_000,
  [TT.warpScrambler2]: 296_000,
  [TT.nanofiber2]: 330_000,
  [TT.scourgeFuryHM]: 1_150,
  [TT.scourgeFuryCM]: 3_900,
  [TT.plex]: 4_800_000,
  [T.hurricane]: 31_800_000,
  [T.gila]: 121_000_000,
  [T.occator]: 41_500_000,
  [T.damagedAnn]: 38_900,
  [T.smashedTriggerUnit]: 41_500,
  [T.friedInterfaceCircuit]: 121_000,
  [T.wardConsole]: 98_000,
  [T.lorentzFluid]: 54_000,
};

export function registerPrices(): void {
  for (const [id, price] of Object.entries(PRICE_OVERRIDES)) BASE_PRICE[Number(id)] = price;
}
registerPrices();

const typeNames = JSON.parse(
  readFileSync(new URL('../../../../../public/data/types.json', import.meta.url), 'utf8')
) as Record<string, { name: string; groupID: number }>;
export const nameOfType = (id: number): string =>
  NPC_SHIP_TYPES.find((npc) => npc.id === id)?.name ?? typeNames[String(id)]?.name ?? `Type ${id}`;

export const MINUTE = MINUTE_MS;
export const HOUR = HOUR_MS;
export const DAY = DAY_MS;

export const ARDEN_SHIPS = {
  newDrake: { itemId: 2_100_000_001, name: 'Slow Burn' },
  amarrDrake: { itemId: 2_100_000_002, name: 'Old Faithful' },
  amarrHurricane: { itemId: 2_100_000_003, name: 'Amarr Runabout' },
} as const;

export const WALLET_NOW = {
  [ARDEN.id]: 150_240_615.38,
  [MIRA.id]: 19_873_440.12,
  [TOBIN.id]: 24_118_902.77,
} as Record<number, number>;

export const CAST_IDS = [ARDEN.id, MIRA.id, TOBIN.id] as const;
