import { readFileSync } from 'node:fs';
import { MINUTE_MS } from '../../../../../src/lib/age';
import { sceneClock } from '../../world/clock';

export const EVENING = Date.UTC(2026, 11, 3, 20, 0, 0);
export const LATER = Date.UTC(2026, 11, 3, 21, 20, 0);
export const evening = sceneClock(EVENING);
export const later = sceneClock(LATER);

export type Phase = 'evening' | 'later';
export const phaseStart = (phase: Phase): number => (phase === 'evening' ? EVENING : LATER);

export const GATE_KILL_AGE_MS = 26 * MINUTE_MS;

export const SYS = {
  khanidPrime: 30_003_863,
  kihtaled: 30_003_860,
  gousoviba: 30_003_858,
  mimime: 30_001_691,
  hostni: 30_001_690,
  efa: 30_003_892,
  nourbal: 30_003_884,
  amarr: 30_002_187,
} as const;

export const STATION = {
  khanidPrime: 60_013_825,
  amarr: 60_008_494,
  hostniTribunal: 60_008_977,
} as const;

export const RAVEN = 638;
export const MIMIME_HOSTNI_GATE = 50_005_561;

export const CORP = {
  khanidInnovation: 1_000_151,
  theologyCouncil: 1_000_093,
  imperialShipment: 1_000_072,
  ministryOfAssessment: 1_000_081,
  bloodRaiders: 1_000_134,
} as const;
export const FACTION = {
  amarr: 500_003,
  khanid: 500_008,
  gallente: 500_004,
  sansha: 500_019,
  bloodRaider: 500_012,
} as const;

export const STANDINGS = [
  { from_id: CORP.khanidInnovation, from_type: 'npc_corp', standing: 7.0 },
  { from_id: CORP.theologyCouncil, from_type: 'npc_corp', standing: 5.4 },
  { from_id: FACTION.amarr, from_type: 'faction', standing: 3.2 },
  { from_id: FACTION.khanid, from_type: 'faction', standing: 4.0 },
  { from_id: FACTION.gallente, from_type: 'faction', standing: 0.8 },
  { from_id: FACTION.sansha, from_type: 'faction', standing: -3.9 },
  { from_id: FACTION.bloodRaider, from_type: 'faction', standing: -4.1 },
  { from_id: CORP.bloodRaiders, from_type: 'npc_corp', standing: -3.2 },
] as const;

export const SOCIAL_SKILL_IDS = new Set([3355, 3357, 3359, 3361]);

const data = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(`../../../../../public/data/${file}`, import.meta.url), 'utf8'));

export interface SystemRow {
  id: number;
  name: string;
  security: number;
  regionId: number;
}
export const SYSTEM_ROWS = data<SystemRow[]>('market/systems.json');
export const GATES = data<Record<string, number[]>>('market/jumps.json');
export const STARGATES = data<Record<string, number[]>>('stargates.json');
export const AGENT_FILE = data<{
  agents: [number, string, number, number, number, number, number][];
}>('agents.json');
export const NPC_CORPS = data<{
  factions: { id: number; name: string }[];
  corporations: { id: number; name: string }[];
}>('npcCorporations.json');
const STATION_ROWS = data<{ id: number; name: string }[]>('market/stations.json');
export const STATION_NAME = new Map(STATION_ROWS.map((row) => [row.id, row.name]));
export const SYSTEM_NAME = new Map(SYSTEM_ROWS.map((row) => [row.id, row.name]));

const nameToId = new Map(SYSTEM_ROWS.map((row) => [row.name, row.id]));
export const sysId = (name: string): number => {
  const id = nameToId.get(name);
  if (id === undefined) throw new Error(`unknown system ${name}`);
  return id;
};

export const QUIET_ROUTE = [
  'Khanid Prime',
  'Kihtaled',
  'Gousoviba',
  'Mimime',
  'Hostni',
  'Asesamy',
  'Onazel',
  'Lossa',
  'Emrayur',
  'Tash-Murkon Prime',
  'Bhizheba',
  'Amarr',
].map(sysId);

export const BUSY_KILLS: Record<string, { ship: number; pod: number }> = {
  Efa: { ship: 23, pod: 7 },
  Nourbal: { ship: 15, pod: 4 },
  '3-FKCZ': { ship: 19, pod: 5 },
  'HED-GP': { ship: 11, pod: 3 },
  '0TKF-6': { ship: 14, pod: 2 },
  '9SBB-9': { ship: 8, pod: 2 },
  Ashmarir: { ship: 9, pod: 1 },
  'ED-L9T': { ship: 17, pod: 6 },
  Moro: { ship: 6, pod: 1 },
  Sabusi: { ship: 5, pod: 0 },
};
