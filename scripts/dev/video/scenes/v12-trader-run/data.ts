import { readFileSync } from 'node:fs';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../../../src/lib/age';
import { setWorldNow, worldNow } from '../../world/clock';
import { ALLIANCE, CORPORATION, STATIONS, SYSTEMS } from '../../world/cast';
import { SKILLS } from '../../world/skills';

const data = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(`../../../../../public/data/${file}`, import.meta.url), 'utf8'));
const TYPES =
  data<Record<string, { name: string; groupID: number; volume?: number }>>('types.json');
const TYPE_BY_NAME = new Map(Object.entries(TYPES).map(([id, row]) => [row.name, Number(id)]));
export const typeId = (name: string): number => {
  const id = TYPE_BY_NAME.get(name);
  if (id === undefined) throw new Error(`V12: unknown type "${name}"`);
  return id;
};
export const typeName = (id: number): string => TYPES[String(id)]?.name ?? `Type ${id}`;

export const RHEA = { id: 90_000_021, name: 'Rhea Callisto', ownerHash: 'WORLD-RHEA' } as const;
export { CORPORATION, ALLIANCE, STATIONS, SYSTEMS };

export const FORGE = 10000002;
export const DOMAIN = 10000043;
export const SINQ = 10000032;
export const AMARR = STATIONS.amarr;
export const JITA = STATIONS.jita;
export const DODIXIE = STATIONS.dodixie;

export type V12State = 'haul' | 'evening' | 'morning';

const todayUtc = Date.UTC(2026, 11, 3);
const STATE_AT: Record<V12State, number> = {
  haul: todayUtc + 19 * HOUR_MS + 38 * MINUTE_MS,
  evening: todayUtc + 22 * HOUR_MS + 14 * MINUTE_MS,
  morning: todayUtc + DAY_MS + 9 * HOUR_MS + 6 * MINUTE_MS,
};
export const BUY_AT = todayUtc + 20 * HOUR_MS + 4 * MINUTE_MS;
export const LIST_AT = todayUtc + 22 * HOUR_MS + 2 * MINUTE_MS;

export const V12_CLOCK = { state: 'haul' as V12State };
export function setState(state: V12State): number {
  V12_CLOCK.state = state;
  setWorldNow(STATE_AT[state]);
  return STATE_AT[state];
}
export const vnow = worldNow;
export const iso = (ms: number): string => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

export const tick4 = (price: number): number => {
  if (price <= 0) return 0;
  const digits = Math.floor(Math.log10(price));
  const step = 10 ** Math.max(digits - 3, -2);
  return Math.round(Math.round(price / step) * step * 100) / 100;
};

export interface Level {
  price: number;
  units: number;
  orders: number;
}

export interface TradeItem {
  name: string;
  id: number;
  volume: number;
  amarr: Level[];
  amarrBuyMax: number;
  jita: Level[];
  jitaBuy: Level[];
  dodixieBuy?: Level[];
  dodixieSell?: Level[];
  perDay: number;
  daysWithTrades: number;
  ordersPerDay: number;
  recent: number;
  fill?: boolean;
  bait?: boolean;
}

const lv = (price: number, units: number, orders = 1): Level => ({ price, units, orders });
const climb = (first: number, units: number[], step = 0.006): Level[] =>
  units.map((u, i) =>
    lv(tick4(first * (1 + step * i + (i > 0 ? 0.002 * i : 0))), u, i === 0 ? 2 : 1 + (i % 3))
  );
const bids = (top: number, units: number[]): Level[] =>
  units.map((u, i) => lv(tick4(top * (1 - 0.008 * i)), u, 1 + (i % 2)));

interface Spec {
  name: string;
  amarr: number;
  amarrUnits: number[];
  jita: number;
  jitaUnits: number[];
  sd?: number;
  perDay: number;
  days: number;
  recent?: number;
  fill?: boolean;
  bait?: boolean;
}

const SPECS: Spec[] = [
  {
    name: 'Imperial Navy Multifrequency S',
    amarr: 184_200,
    amarrUnits: [300, 420, 380, 500],
    jita: 226_500,
    jitaUnits: [52, 64, 70, 90, 110],
    perDay: 386,
    sd: 3,
    days: 29,
  },
  {
    name: 'Imperial Navy Multifrequency M',
    amarr: 611_800,
    amarrUnits: [120, 160, 140, 210],
    jita: 744_000,
    jitaUnits: [24, 31, 38, 52, 60],
    perDay: 222,
    sd: 2,
    days: 28,
  },
  {
    name: 'Imperial Navy Xray S',
    amarr: 157_900,
    amarrUnits: [260, 330, 410, 450],
    jita: 189_400,
    jitaUnits: [44, 51, 66, 80, 95],
    perDay: 316,
    sd: 4,
    days: 27,
  },
  {
    name: 'Imperial Navy Xray M',
    amarr: 534_300,
    amarrUnits: [90, 140, 150, 190],
    jita: 658_200,
    jitaUnits: [19, 26, 31, 44, 51],
    perDay: 176,
    sd: 3,
    days: 26,
  },
  {
    name: 'Imperial Navy Gamma S',
    amarr: 141_300,
    amarrUnits: [310, 380, 450, 520],
    jita: 164_900,
    jitaUnits: [60, 72, 88, 91, 120],
    perDay: 351,
    sd: 5,
    days: 29,
  },
  {
    name: 'Imperial Navy Gamma M',
    amarr: 468_100,
    amarrUnits: [70, 110, 120, 160],
    jita: 548_000,
    jitaUnits: [15, 22, 27, 38, 46],
    perDay: 140,
    sd: 6,
    days: 24,
  },
  {
    name: 'Imperial Navy Ultraviolet S',
    amarr: 129_400,
    amarrUnits: [280, 340, 400, 450],
    jita: 171_000,
    jitaUnits: [38, 46, 58, 66, 90],
    perDay: 211,
    sd: 3,
    days: 23,
  },
  {
    name: 'Imperial Navy Ultraviolet M',
    amarr: 441_200,
    amarrUnits: [60, 90, 110, 140],
    jita: 587_000,
    jitaUnits: [12, 17, 21, 30, 36],
    perDay: 123,
    sd: 7,
    days: 18,
  },
  {
    name: 'Dark Blood Multifrequency M',
    amarr: 2_380_000,
    amarrUnits: [40, 55, 60, 80],
    jita: 3_050_000,
    jitaUnits: [6, 9, 11, 16, 22],
    perDay: 56,
    sd: 2,
    days: 23,
  },
  {
    name: 'Dark Blood Xray M',
    amarr: 2_151_000,
    amarrUnits: [34, 45, 52, 70],
    jita: 2_790_000,
    jitaUnits: [5, 8, 10, 14, 19],
    perDay: 49,
    sd: 3,
    days: 19,
  },
  {
    name: 'Blood Multifrequency S',
    amarr: 410_300,
    amarrUnits: [90, 120, 140, 180],
    jita: 505_000,
    jitaUnits: [14, 20, 24, 31, 40],
    perDay: 105,
    sd: 4,
    days: 22,
  },
  {
    name: 'Imperial Navy Multifrequency L',
    amarr: 9_500_000,
    amarrUnits: [16, 24, 30, 40],
    jita: 10_906_000,
    jitaUnits: [3, 5, 6, 9, 12],
    perDay: 18,
    sd: 3,
    days: 21,
  },
  {
    name: 'Imperial Navy Radio M',
    amarr: 296_000,
    amarrUnits: [200, 260, 300, 380],
    jita: 1_180_000,
    jitaUnits: [8, 6, 4],
    perDay: 31,
    days: 21,
    recent: 1_150_000,
    bait: true,
  },
  {
    name: 'Imperial Navy Heat Sink',
    amarr: 3_152_000,
    amarrUnits: [12, 16, 18, 24],
    jita: 3_780_000,
    jitaUnits: [3, 5, 6, 9, 12],
    perDay: 11,
    sd: 4,
    days: 21,
    fill: true,
  },
  {
    name: 'Imperial Navy Capacitor Power Relay',
    amarr: 1_052_000,
    amarrUnits: [20, 28, 30, 44],
    jita: 1_310_000,
    jitaUnits: [5, 8, 10, 13, 15],
    perDay: 15,
    sd: 4,
    days: 22,
    fill: true,
  },
  {
    name: 'Imperial Navy Medium Armor Repairer',
    amarr: 1_421_000,
    amarrUnits: [14, 22, 26, 34],
    jita: 1_720_000,
    jitaUnits: [4, 6, 8, 11, 14],
    perDay: 12,
    sd: 4,
    days: 20,
    fill: true,
  },
];

function build(spec: Spec): TradeItem {
  const id = typeId(spec.name);
  const amarr = climb(spec.amarr, spec.amarrUnits, 0.009);
  const ahead = Math.max(2, Math.round(((spec.sd ?? 2) - 1) * spec.perDay));
  const jitaUnits = spec.bait
    ? spec.jitaUnits
    : [
        Math.round(ahead * 0.6),
        ahead - Math.round(ahead * 0.6),
        Math.round(ahead * 0.8),
        Math.round(ahead * 0.9),
        Math.round(ahead * 1.2),
      ];
  const jita = climb(spec.jita, jitaUnits, spec.bait ? 0.004 : 0.006);
  return {
    name: spec.name,
    id,
    volume: TYPES[String(id)]?.volume ?? 1,
    amarr,
    amarrBuyMax: tick4(spec.amarr * 0.93),
    jita,
    jitaBuy: bids(tick4(spec.jita * 0.935), [120, 180, 260, 400]),
    perDay: spec.perDay,
    daysWithTrades: spec.days,
    ordersPerDay: spec.bait ? 3.2 : 11 + (id % 7),
    recent: spec.recent ?? tick4(spec.jita * 1.004),
    ...(spec.fill ? { fill: true } : {}),
    ...(spec.bait ? { bait: true } : {}),
  };
}

export const ITEMS: TradeItem[] = SPECS.map(build);
export const ITEM_BY_ID = new Map(ITEMS.map((item) => [item.id, item]));
export const itemNamed = (name: string): TradeItem => {
  const item = ITEMS.find((entry) => entry.name === name);
  if (!item) throw new Error(`V12: no trade item ${name}`);
  return item;
};

export interface Aggregate {
  buy: {
    max: string;
    min: string;
    volume: string;
    orderCount: string;
    weightedAverage: string;
    median: string;
  };
  sell: {
    max: string;
    min: string;
    volume: string;
    orderCount: string;
    weightedAverage: string;
    median: string;
  };
}
const side = (levels: Level[], pick: 'min' | 'max') => {
  const live = levels.filter((l) => l.units > 0);
  if (live.length === 0)
    return { max: '0', min: '0', volume: '0', orderCount: '0', weightedAverage: '0', median: '0' };
  const prices = live.map((l) => l.price);
  const volume = live.reduce((s, l) => s + l.units, 0);
  const avg = live.reduce((s, l) => s + l.price * l.units, 0) / volume;
  const best = pick === 'min' ? Math.min(...prices) : Math.max(...prices);
  return {
    max: String(Math.max(...prices)),
    min: String(Math.min(...prices)),
    volume: String(volume),
    orderCount: String(live.reduce((s, l) => s + l.orders, 0)),
    weightedAverage: String(avg),
    median: String(best),
  };
};
export const aggregateOf = (sell: Level[], buy: Level[]): Aggregate => ({
  buy: side(buy, 'max'),
  sell: side(sell, 'min'),
});

export const SKILL_LEVELS: Record<string, number> = {
  Trade: 5,
  Retail: 5,
  Wholesale: 3,
  Tycoon: 0,
  Accounting: 5,
  'Broker Relations': 5,
  'Advanced Broker Relations': 4,
  Marketing: 4,
  Daytrading: 3,
  Procurement: 4,
  Visibility: 4,
  Contracting: 4,
  'Corporation Contracting': 3,
  'Spaceship Command': 5,
  'Transport Ships': 5,
  'Gallente Industrial': 5,
  'Minmatar Industrial': 5,
  'Amarr Industrial': 4,
  'Caldari Industrial': 4,
  'Advanced Spaceship Command': 4,
  Navigation: 5,
  'Warp Drive Operation': 4,
  'Evasive Maneuvering': 4,
  'Acceleration Control': 4,
  'High Speed Maneuvering': 3,
  Afterburner: 4,
  'Fuel Conservation': 3,
  'Jump Drive Operation': 0,
  Mechanics: 5,
  'Hull Upgrades': 4,
  Engineering: 5,
  'Energy Management': 4,
  'Shield Management': 3,
  'Shield Operation': 4,
  Negotiation: 4,
  'Fast Talk': 3,
  Connections: 3,
  Diplomacy: 3,
  Social: 5,
};
const GROUP_LEVEL: Record<string, number> = {
  Trade: 4,
  Social: 4,
  'Spaceship Command': 2,
  Navigation: 3,
  Engineering: 3,
  Armor: 3,
  Shields: 3,
  Targeting: 3,
  'Electronic Systems': 3,
  Scanning: 3,
  'Resource Processing': 2,
  Production: 2,
  Science: 2,
  Gunnery: 1,
  Missiles: 1,
  Drones: 2,
  'Fleet Support': 2,
  'Planet Management': 1,
};
const SP_AT = [0, 250, 1415, 8000, 45255, 256000];
export const levelOf = (name: string, group: string): number =>
  SKILL_LEVELS[name] ?? GROUP_LEVEL[group] ?? 1;

export function rheaSkills() {
  const skills = SKILLS.map((skill) => {
    const level = levelOf(skill.name, skill.groupName);
    return {
      skill_id: skill.typeID,
      trained_skill_level: level,
      active_skill_level: level,
      skillpoints_in_skill: Math.round(SP_AT[level]! * skill.rank),
    };
  }).filter((s) => s.trained_skill_level > 0);
  return {
    skills,
    total_sp: skills.reduce((s, e) => s + e.skillpoints_in_skill, 0),
    unallocated_sp: 0,
  };
}

export const RHEA_WALLET = 1_482_906_411.37;
export const MASTODON = typeId('Mastodon');
export const DODIXIE_NAME = 'Dodixie IX - Moon 20 - Federation Navy Assembly Plant';
