import { clamp } from '../math';

type Lch = [number, number, number];

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function fromLinear(c: number): number {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(clamp(v, 0, 1) * 255);
}

export const hexRgb = (hex: string): number[] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function hexToOklch(hex: string): Lch {
  const [r, g, b] = hexRgb(hex).map((c) => toLinear(c / 255));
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

function mix(a: string, b: string, chroma = 1, lift = 0): string {
  const [la, ca, ha] = hexToOklch(a);
  const [lb, cb, hb] = hexToOklch(b);
  let dh = hb - ha;
  if (dh > Math.PI) dh -= 2 * Math.PI;
  if (dh < -Math.PI) dh += 2 * Math.PI;
  return oklchToHex([(la + lb) / 2 + lift, ((ca + cb) / 2) * chroma, ha + dh / 2]);
}

export const COUNT_ANCHORS = {
  gray: '#5c6b7a',
  blue: '#57c7f4',
  yellow: '#f5b94a',
  orange: '#fa965a',
  red: '#ff7369',
} as const;

const { gray, blue, yellow, orange, red } = COUNT_ANCHORS;

export const COUNT_STEPS: readonly string[] = [
  gray,
  mix(gray, blue),
  blue,
  mix(blue, yellow, 0.25, 0.08),
  yellow,
  mix(yellow, orange),
  orange,
  mix(orange, red),
  red,
];

export interface CountBucket {
  from: number;
  label: string;
  color: string;
}

export function countBuckets(edges: readonly number[], colors: readonly string[]): CountBucket[] {
  return edges.map((from, i) => ({
    from,
    label: from === 0 ? '0' : i === edges.length - 1 ? `${from}+` : `${from}–${edges[i + 1] - 1}`,
    color: colors[i],
  }));
}

export function percentBuckets(
  edges: readonly number[],
  colors: readonly string[],
  format: (value: number) => string
): CountBucket[] {
  return edges.map((from, i) => ({
    from,
    label:
      i === 0
        ? `<${format(edges[1])}`
        : i === edges.length - 1
          ? `≥${format(from)}`
          : `${format(from)}–${format(edges[i + 1])}`,
    color: colors[i],
  }));
}

export const JUMP_BUCKETS = countBuckets([0, 1, 10, 50, 100, 150, 300, 500, 1000], COUNT_STEPS);
export const NPC_KILL_BUCKETS = countBuckets([0, 1, 10, 50, 100, 200, 300, 500, 800], COUNT_STEPS);
export const SHIP_KILL_BUCKETS = countBuckets([0, 1, 3, 6, 10], Object.values(COUNT_ANCHORS));

export function bucketOf(value: number, buckets: readonly CountBucket[]): number {
  return Math.max(
    0,
    buckets.findLastIndex((b) => value >= b.from)
  );
}
