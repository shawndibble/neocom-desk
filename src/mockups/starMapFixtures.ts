import fixture from './starMapFixture.json';

export interface MapSystem {
  id: number;
  name: string;
  x: number;
  y: number;
  security: number;
  regionId: number;
  constellationId: number;
  ly: [number, number, number];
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
  ly: [row[7] as number, row[8] as number, row[9] as number],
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
  for (const highsecOnly of [true, false]) {
    const without = new Set([...avoid].filter((id) => id !== to));
    jumpsFrom(from, without, highsecOnly && SYSTEM_BY_ID.get(to)!.security >= 0.45);
    const prev = PREV.get(from)!;
    if (from !== to && !prev.has(to)) continue;
    const out = [to];
    while (out[0] !== from) out.unshift(prev.get(out[0])!);
    return out;
  }
  return [from, to];
}

function hash(n: number): number {
  let h = n ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const INITIAL_AVOIDED: ReadonlySet<number> = new Set(
  ['Rancer', 'Amamake', 'Tama'].map((n) => systemNamed(n).id)
);
export const INITIAL_STOPS = ['Jita', 'Dodixie', 'Amarr'].map((n) => systemNamed(n).id);

export function routeFor(stops: readonly number[], avoided: ReadonlySet<number>): number[] {
  return stops
    .slice(1)
    .flatMap((to, i) =>
      i === 0 ? path(stops[i], to, avoided) : path(stops[i], to, avoided).slice(1)
    );
}

export interface Trip {
  stops: number[];
  route: number[];
  avoided: ReadonlySet<number>;
}

export function makeTrip(stops: number[], avoided: ReadonlySet<number>): Trip {
  return { stops, avoided, route: stops.length > 1 ? routeFor(stops, avoided) : stops };
}

export const INITIAL_TRIP = makeTrip(INITIAL_STOPS, INITIAL_AVOIDED);
export const NO_TRIP: Trip = { stops: [], route: [], avoided: INITIAL_AVOIDED };

export const SHIP_CLASSES = {
  'Jump freighter': 10,
  'Carrier, dread, FAX': 7,
  'Black ops': 8,
  'Supercarrier, titan': 6,
} as const;
export type ShipClass = keyof typeof SHIP_CLASSES;

export interface JumpDrive {
  originId: number;
  shipClass: ShipClass;
  ly: number;
  reach: ReadonlySet<number>;
}

export function jumpDriveFrom(originId: number, shipClass: ShipClass): JumpDrive {
  const ly = SHIP_CLASSES[shipClass];
  const o = SYSTEM_BY_ID.get(originId)!.ly;
  const reach = new Set(
    SYSTEMS.filter(
      (s) =>
        s.id !== originId &&
        s.security < 0.45 &&
        s.regionId !== 10000070 &&
        Math.hypot(s.ly[0] - o[0], s.ly[1] - o[1], s.ly[2] - o[2]) <= ly
    ).map((s) => s.id)
  );
  return { originId, shipClass, ly, reach };
}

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

const logUniform = (low: number, high: number, u: number) => Math.round(low * (high / low) ** u);

export function activityOf(s: MapSystem): SystemActivity {
  const r = hash(s.id);
  const u = hash(s.id + 3);
  const hot = HOT.get(s.id);
  const shipKills = hot ?? (r > 0.93 ? Math.floor(hash(s.id + 1) * 5) + 1 : 0);
  const podKills = hot ? Math.ceil(hot / 4) : shipKills > 2 ? 1 : 0;
  const v = hash(s.id + 2);
  const npcKills =
    s.security < 0.05
      ? v < 0.2
        ? 0
        : logUniform(1, 1200, hash(s.id + 4))
      : v < (s.security >= 0.45 ? 0.75 : 0.5)
        ? 0
        : logUniform(1, s.security >= 0.45 ? 20 : 60, hash(s.id + 4));
  const fromHub = HUB_DIST.get(s.id) ?? 99;
  const jumps =
    HUB_JUMPS.get(s.id) ??
    (s.security >= 0.45
      ? logUniform(8, Math.max(40, 900 / (1 + fromHub / 3)), u)
      : s.security >= 0.05
        ? logUniform(1, 200, u)
        : u < 0.25
          ? 0
          : logUniform(1, 60, u));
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

const NPC_NULL = new Set(
  ['Syndicate', 'Curse', 'Great Wildlands', 'Venal', 'Stain', 'Outer Ring'].map((n) =>
    Number(Object.keys(REGION_NAMES).find((id) => REGION_NAMES[id] === n))
  )
);

function regionHolder(regionId: number): number {
  const members = SYSTEMS.filter((m) => m.regionId === regionId);
  const cx = members.reduce((sum, m) => sum + m.x, 0) / members.length - WORLD_SIZE / 2;
  const cy = members.reduce((sum, m) => sum + m.y, 0) / members.length - WORLD_SIZE / 2;
  const sector = (Math.atan2(cy, cx) + Math.PI) / (2 * Math.PI);
  return Math.floor(sector * 10) % 10;
}
const REGION_HOLDER = new Map<number, number>();

export function sovOf(s: MapSystem): string | null {
  if (s.security >= 0.05 || s.regionId >= 10000070 || NPC_NULL.has(s.regionId)) return null;
  const roll = hash(s.constellationId * 31);
  if (roll < 0.08) return null;
  if (!REGION_HOLDER.has(s.regionId)) REGION_HOLDER.set(s.regionId, regionHolder(s.regionId));
  const main = REGION_HOLDER.get(s.regionId)!;
  if (roll > 0.85)
    return ALLIANCES[(main + 1 + Math.floor(hash(s.regionId) * 2)) % ALLIANCES.length];
  return ALLIANCES[main];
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
export type IncursionRoleName = 'Staging' | 'Vanguard' | 'Assault' | 'Headquarters';

export function incursionRoleOf(s: MapSystem): IncursionRoleName | null {
  if (!INCURSION_CONSTELLATIONS.has(s.constellationId)) return null;
  const members = SYSTEMS.filter((m) => m.constellationId === s.constellationId).map((m) => m.id);
  const index = members.indexOf(s.id);
  if (index === 0) return 'Headquarters';
  if (index === members.length - 1) return 'Staging';
  return index <= 2 ? 'Assault' : 'Vanguard';
}
export const incursionOf = (s: MapSystem): boolean => incursionRoleOf(s) !== null;

export const HOLES = [
  { systemId: systemNamed('Oursulaert').id, hub: 'Thera', jumpsSaved: 9 },
  { systemId: systemNamed('Ikao').id, hub: 'Turnur', jumpsSaved: 6 },
];

export const BRIDGES: [number, number][] = [
  [systemNamed('1DQ1-A').id, systemNamed('T5ZI-S').id],
  [systemNamed('M-OEE8').id, systemNamed('EC-P8R').id],
];

export const TRADE_HUBS = new Set(
  ['Jita', 'Amarr', 'Dodixie', 'Rens', 'Hek'].map((n) => systemNamed(n).id)
);

const HUB_DIST = (() => {
  const dist = new Map([...TRADE_HUBS].map((id) => [id, 0]));
  const queue = [...TRADE_HUBS];
  for (let i = 0; i < queue.length; i++) {
    for (const next of NEIGHBOURS.get(queue[i]) ?? []) {
      if (dist.has(next)) continue;
      dist.set(next, dist.get(queue[i])! + 1);
      queue.push(next);
    }
  }
  return dist;
})();

export const neighboursOf = (id: number): number[] => NEIGHBOURS.get(id) ?? [];

export function jumpsFromYou(id: number, avoided: ReadonlySet<number>): number | null {
  return jumpsFrom(ACTIVE_SYSTEM, new Set([...avoided].filter((a) => a !== id))).get(id) ?? null;
}

export const CONSTELLATION_NAMES: Record<string, string> = fixture.constellations;
export const constellationNameOf = (s: MapSystem): string =>
  CONSTELLATION_NAMES[String(s.constellationId)];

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
  service: StationService,
  avoided: ReadonlySet<number>
): { system: MapSystem; jumps: number }[] {
  const dist = jumpsFrom(from, avoided);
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
    id: Number(id),
    name: REGION_NAMES[id],
    x: members.reduce((sum, s) => sum + s.x, 0) / members.length,
    y: members.reduce((sum, s) => sum + s.y, 0) / members.length,
  };
});
