import { ALLIANCES, REGION_NAMES, SYSTEMS, sovOf } from './starMapFixtures';

const SOV_COLORS = [
  '#4e9cf5',
  '#f5b94a',
  '#5fd584',
  '#b48cff',
  '#f28fb0',
  '#3fd5e0',
  '#c49a6c',
  '#c3e86b',
  '#e6e9ef',
  '#e05fd0',
];
const FW_COLORS = ['#4e9cf5', '#5fd584', '#f5b94a', '#e57ab8'];
export const OTHER_ALLIANCE_COLOR = '#8a96a6';
export const NO_SOV_RING = '#586c86';
export const FAINT_DOT = '#3a4656';

export const INCURSION_ROLES = ['Staging', 'Vanguard', 'Assault', 'Headquarters'] as const;
export type IncursionRole = (typeof INCURSION_ROLES)[number];
export const INCURSION_COLORS: Record<IncursionRole, string> = {
  Staging: '#e6e9ef',
  Vanguard: '#3fd5e0',
  Assault: '#f5b94a',
  Headquarters: '#e05fd0',
};

const holdings = new Map<string, number>();
for (const s of SYSTEMS) {
  const sov = sovOf(s);
  if (sov) holdings.set(sov, (holdings.get(sov) ?? 0) + 1);
}
export const TOP_HOLDERS = ALLIANCES.filter((a) => holdings.has(a))
  .sort((a, b) => holdings.get(b)! - holdings.get(a)!)
  .slice(0, SOV_COLORS.length);

export function allianceColor(name: string): string {
  const rank = TOP_HOLDERS.indexOf(name);
  return rank < 0 ? OTHER_ALLIANCE_COLOR : SOV_COLORS[rank];
}
export const fwColor = (faction: number): string => FW_COLORS[faction];

type Lch = [number, number, number];

function toLinear(c: number) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function fromLinear(c: number) {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, v)) * 255);
}

function hexToOklch(hex: string): Lch {
  const [r, g, b] = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}

function oklchToHex([L, C, H]: Lch): string {
  const A = C * Math.cos(H);
  const B = C * Math.sin(H);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return `#${rgb.map((c) => fromLinear(c).toString(16).padStart(2, '0')).join('')}`;
}

function mix(a: string, b: string, t = 0.5, chroma = 1, lift = 0): string {
  const [la, ca, ha] = hexToOklch(a);
  const [lb, cb, hb] = hexToOklch(b);
  let dh = hb - ha;
  if (dh > Math.PI) dh -= 2 * Math.PI;
  if (dh < -Math.PI) dh += 2 * Math.PI;
  return oklchToHex([la + (lb - la) * t + lift, (ca + (cb - ca) * t) * chroma, ha + dh * t]);
}

const GRAY = '#5c6b7a';
const BLUE = '#57c7f4';
const YELLOW = '#f5b94a';
const ORANGE = '#fa965a';
const RED = '#ff7369';

export const COUNT_STEPS = [
  GRAY,
  mix(GRAY, BLUE),
  BLUE,
  mix(BLUE, YELLOW, 0.5, 0.25, 0.08),
  YELLOW,
  mix(YELLOW, ORANGE),
  ORANGE,
  mix(ORANGE, RED),
  RED,
];

export interface Bucket {
  from: number;
  label: string;
  color: string;
}

function scale(edges: number[], steps: string[]): Bucket[] {
  return edges.map((from, i) => ({
    from,
    label: from === 0 ? '0' : i === edges.length - 1 ? `${from}+` : `${from}–${edges[i + 1] - 1}`,
    color: steps[i],
  }));
}

export const JUMP_SCALE = scale([0, 1, 10, 50, 100, 150, 300, 500, 1000], COUNT_STEPS);
export const NPC_SCALE = scale([0, 1, 10, 50, 100, 200, 300, 500, 800], COUNT_STEPS);
export const KILL_SCALE = scale([0, 1, 3, 6, 10], [GRAY, BLUE, YELLOW, ORANGE, RED]);

export function bucketOf(value: number, buckets: Bucket[]): { bucket: Bucket; step: number } {
  const step = buckets.findLastIndex((b) => value >= b.from);
  return { bucket: buckets[step], step };
}

const REGION_TONES = ['#8ea0b8', '#a3b3c7', '#7d8ea6'];

export const REGION_SOV_TINT = new Map(
  Object.keys(REGION_NAMES).map((id, i) => {
    const counts = new Map<string, number>();
    for (const s of SYSTEMS) {
      const sov = String(s.regionId) === id ? sovOf(s) : null;
      if (sov) counts.set(sov, (counts.get(sov) ?? 0) + 1);
    }
    const main = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
    return [
      Number(id),
      { neutral: REGION_TONES[i % REGION_TONES.length], sov: main ? allianceColor(main) : null },
    ];
  })
);
