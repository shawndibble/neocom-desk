import fixture from './starMapFixture.json';

export interface MapSystem {
  id: number;
  name: string;
  x: number;
  y: number;
  security: number;
  regionId: number;
  constellationId: number;
}

export type ColorBy = 'security' | 'sov' | 'kills' | 'npc' | 'jumps' | 'incursions' | 'fw';

export const COLOR_BY_LABEL: Record<ColorBy, string> = {
  security: 'Security',
  sov: 'Sov holder',
  kills: 'Ship and pod kills',
  npc: 'NPC kills',
  jumps: 'Jumps',
  incursions: 'Incursions',
  fw: 'Faction warfare',
};

export const WORLD_SIZE: number = fixture.size;
export const REGION_NAMES: Record<string, string> = fixture.regions;

export const SYSTEMS: MapSystem[] = fixture.systems.map((row) => ({
  id: row[0] as number,
  name: row[1] as string,
  x: row[2] as number,
  y: row[3] as number,
  security: row[4] as number,
  regionId: row[5] as number,
  constellationId: row[6] as number,
}));

export const SYSTEM_BY_ID = new Map(SYSTEMS.map((s) => [s.id, s]));
const BY_NAME = new Map(SYSTEMS.map((s) => [s.name, s]));
export const systemNamed = (name: string): MapSystem => BY_NAME.get(name)!;

export const EDGES: number[] = fixture.edges;

const NEIGHBOURS = new Map<number, number[]>();
for (let i = 0; i < EDGES.length; i += 2) {
  const a = EDGES[i];
  const b = EDGES[i + 1];
  NEIGHBOURS.set(a, [...(NEIGHBOURS.get(a) ?? []), b]);
  NEIGHBOURS.set(b, [...(NEIGHBOURS.get(b) ?? []), a]);
}

function jumpsFrom(
  start: number,
  avoid: ReadonlySet<number> = new Set(),
  highsecOnly = false
): Map<number, number> {
  const dist = new Map([[start, 0]]);
  const prev = new Map<number, number>();
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    for (const next of NEIGHBOURS.get(at) ?? []) {
      if (dist.has(next) || avoid.has(next)) continue;
      if (highsecOnly && SYSTEM_BY_ID.get(next)!.security < 0.45) continue;
      dist.set(next, dist.get(at)! + 1);
      prev.set(next, at);
      queue.push(next);
    }
  }
  PREV.set(start, prev);
  return dist;
}
const PREV = new Map<number, Map<number, number>>();

function path(from: number, to: number, avoid: ReadonlySet<number>): number[] {
  jumpsFrom(from, avoid, true);
  const prev = PREV.get(from)!;
  const out = [to];
  while (out[0] !== from) out.unshift(prev.get(out[0])!);
  return out;
}

function hash(n: number): number {
  let h = n ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const AVOIDED = new Set(['Rancer', 'Amamake', 'Tama'].map((n) => systemNamed(n).id));

export const TRIP_NAMES = ['Jita', 'Dodixie', 'Amarr'];
export const TRIP: number[] = TRIP_NAMES.slice(1).flatMap((name, i) => {
  const leg = path(systemNamed(TRIP_NAMES[i]).id, systemNamed(name).id, AVOIDED);
  return i === 0 ? leg : leg.slice(1);
});
export const STOPS = TRIP_NAMES.map((n) => systemNamed(n).id);

export const GATE_KILLS = {
  systemId: systemNamed('Uedama').id,
  gate: 'Sivala',
  kills: 3,
  km: 300,
  minutes: 30,
};

const HOT = new Map(
  [
    ['Uedama', 14],
    ['Sivala', 6],
    ['Tama', 22],
    ['Rancer', 11],
    ['Amamake', 17],
    ['Jita', 4],
    ['Perimeter', 3],
    ['1DQ1-A', 9],
    ['M-OEE8', 12],
    ['EC-P8R', 8],
  ].map(([n, k]) => [systemNamed(n as string).id, k as number])
);

const HUB_JUMPS = new Map(
  [
    ['Jita', 2870],
    ['Perimeter', 1630],
    ['Amarr', 1450],
    ['Dodixie', 820],
    ['Rens', 610],
    ['Hek', 540],
    ['Uedama', 920],
    ['Sivala', 880],
  ].map(([n, k]) => [systemNamed(n as string).id, k as number])
);

export interface SystemActivity {
  shipKills: number;
  podKills: number;
  npcKills: number;
  jumps: number;
}

export function activityOf(s: MapSystem): SystemActivity {
  const r = hash(s.id);
  const hot = HOT.get(s.id);
  const shipKills = hot ?? (r > 0.93 ? Math.floor(hash(s.id + 1) * 5) + 1 : 0);
  const podKills = hot ? Math.ceil(hot / 4) : shipKills > 2 ? 1 : 0;
  const npcKills = s.security < 0.05 && r > 0.35 ? Math.floor(hash(s.id + 2) * 420) : 0;
  const base = s.security >= 0.45 ? 120 : s.security > 0 ? 40 : 12;
  const jumps = HUB_JUMPS.get(s.id) ?? Math.floor(hash(s.id + 3) * base);
  return { shipKills, podKills, npcKills, jumps };
}

export const ALLIANCES = [
  'Brass Meridian Alliance',
  'Northern Kestrel Pact',
  'Hollow Lantern Union',
  'Saltwind Collective',
  'Ninth Ember Coalition',
  'Glass Harbor Accord',
  'Red Tern Syndicate',
  'Quiet Anvil',
  'Vellum Reach',
  'Copper Gull Federation',
  'Iron Pilgrim Order',
  'Silt Orchard',
];

export function sovOf(s: MapSystem): string | null {
  if (s.security >= 0.05 || s.regionId >= 10000070) return null;
  const pick = hash(s.regionId * 7 + (hash(s.constellationId) > 0.7 ? 1 : 0));
  return ALLIANCES[Math.floor(pick * ALLIANCES.length)];
}

export const FW_FACTIONS = [
  'Caldari State',
  'Gallente Federation',
  'Amarr Empire',
  'Minmatar Republic',
];
const FW_REGIONS: Record<string, [number, number]> = {
  'Black Rise': [0, 1],
  Placid: [1, 0],
  'Verge Vendor': [1, 0],
  Essence: [1, 0],
  Devoid: [2, 3],
  'The Bleak Lands': [2, 3],
  Heimatar: [3, 2],
  Metropolis: [3, 2],
  'Molden Heath': [3, 2],
};

export function fwOf(s: MapSystem): { faction: number; contested: number } | null {
  const sides = FW_REGIONS[REGION_NAMES[String(s.regionId)]];
  if (!sides || s.security >= 0.45 || s.security < 0.05) return null;
  return {
    faction: sides[hash(s.id + 5) > 0.6 ? 1 : 0],
    contested: Math.floor(hash(s.id + 6) * 100),
  };
}

const INCURSION_CONSTELLATIONS = new Set(
  ['Tannolen', 'Mara', 'Hek'].map((n) => systemNamed(n).constellationId)
);
export const incursionOf = (s: MapSystem): boolean =>
  INCURSION_CONSTELLATIONS.has(s.constellationId);

export const HOLES = [
  { systemId: systemNamed('Oursulaert').id, hub: 'Thera', jumpsSaved: 9 },
  { systemId: systemNamed('Ikao').id, hub: 'Turnur', jumpsSaved: 6 },
];

export const BRIDGES: [number, number][] = [
  [systemNamed('1DQ1-A').id, systemNamed('T5ZI-S').id],
  [systemNamed('M-OEE8').id, systemNamed('EC-P8R').id],
];

export const JUMP_DRIVE = {
  originId: fixture.jumpDrive.origin,
  ly: fixture.jumpDrive.ly,
  reach: new Set<number>(fixture.jumpDrive.reach),
  shipClass: 'Dreadnought',
};

export const TRADE_HUBS = new Set(
  ['Jita', 'Amarr', 'Dodixie', 'Rens', 'Hek'].map((n) => systemNamed(n).id)
);

export const SERVICES = ['Clone bay', 'Repair', 'Fitting', 'Reprocessing', 'Insurance'] as const;
export type StationService = (typeof SERVICES)[number];

export interface StationFact {
  name: string;
  services: StationService[];
}

export function stationsOf(s: MapSystem): StationFact[] {
  if (s.security < 0.05 && !TRADE_HUBS.has(s.id)) return [];
  const count = TRADE_HUBS.has(s.id) ? 3 : Math.floor(hash(s.id + 8) * 3);
  return Array.from({ length: count }, (_, i) => ({
    name: `${s.name} ${['IV - Moon 4', 'VII - Moon 1', 'II'][i]} - ${['Caldari Navy Assembly Plant', 'Federation Navy Testing Facilities', 'Republic Fleet Logistic Support'][Math.floor(hash(s.id + i) * 3)]}`,
    services: SERVICES.filter((_, k) => TRADE_HUBS.has(s.id) || hash(s.id * 13 + i * 5 + k) > 0.45),
  }));
}

export const CHARACTERS = [
  { name: 'Kestrel Vane', systemId: systemNamed('Jita').id, active: true },
  { name: 'Orsa Tellemar', systemId: systemNamed('Tama').id, active: false },
];

export const ACTIVE_SYSTEM = CHARACTERS[0].systemId;

export type NearestKind = 'hub' | 'highsec' | 'service' | 'incursion' | 'hole';

export const NEAREST_LABEL: Record<NearestKind, string> = {
  hub: 'Trade hub',
  highsec: 'High-sec system',
  service: 'Station with a service',
  incursion: 'Incursion',
  hole: 'Thera / Turnur hole',
};

export function findNearest(
  from: number,
  kind: NearestKind,
  service: StationService = 'Clone bay'
): { system: MapSystem; jumps: number }[] {
  const dist = jumpsFrom(from, AVOIDED);
  const holeIds = new Set(HOLES.map((h) => h.systemId));
  const match = (s: MapSystem) =>
    kind === 'hub'
      ? TRADE_HUBS.has(s.id)
      : kind === 'highsec'
        ? s.security >= 0.45
        : kind === 'incursion'
          ? incursionOf(s)
          : kind === 'hole'
            ? holeIds.has(s.id)
            : stationsOf(s).some((st) => st.services.includes(service));
  return [...dist]
    .map(([id, jumps]) => ({ system: SYSTEM_BY_ID.get(id)!, jumps }))
    .filter((r) => match(r.system))
    .sort((a, b) => a.jumps - b.jumps || a.system.name.localeCompare(b.system.name))
    .slice(0, 5);
}

export const regionNameOf = (s: MapSystem): string => REGION_NAMES[String(s.regionId)];

export const REGION_CENTRES = Object.keys(REGION_NAMES).map((id) => {
  const members = SYSTEMS.filter((s) => String(s.regionId) === id);
  return {
    name: REGION_NAMES[id],
    x: members.reduce((sum, s) => sum + s.x, 0) / members.length,
    y: members.reduce((sum, s) => sum + s.y, 0) / members.length,
  };
});
