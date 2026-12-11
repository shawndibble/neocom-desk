import { sum } from '@/engine/math';

export const PLANE_FLOATS = 32;
const TEXTURE_NUMBERS = 16;
const FIRST_TEXTURE_NUMBER = 9;
const CELL = FIRST_TEXTURE_NUMBER + TEXTURE_NUMBERS;
const TINT = CELL + 1;
const SCROLLS = [17, 18, 21, 22];
export const SCROLL_FLOATS = SCROLLS.length;

export interface PlaneRun {
  first: number;
  count: number;
}

export function packPlanes(
  sets: readonly { items: readonly number[][] }[],
  tints: readonly number[][]
): { data: Float32Array; runs: PlaneRun[]; rates: Float32Array } {
  const total = sum(sets.map((set) => set.items.length));
  const data = new Float32Array(total * PLANE_FLOATS);
  const rates = new Float32Array(total * SCROLL_FLOATS);
  const runs: PlaneRun[] = [];
  let first = 0;
  for (const { items } of sets) {
    runs.push({ first, count: items.length });
    items.forEach((item, i) => {
      const [px = 0, py = 0, pz = 0, x = 0, y = 0, z = 0, w = 1, width = 0, height = 0] = item;
      const at = (first + i) * PLANE_FLOATS;
      data.set(
        [
          (1 - 2 * (y * y + z * z)) * width,
          2 * (x * y - z * w) * height,
          2 * (x * z + y * w),
          px,
          2 * (x * y + z * w) * width,
          (1 - 2 * (x * x + z * z)) * height,
          2 * (y * z - x * w),
          py,
          2 * (x * z - y * w) * width,
          2 * (y * z + x * w) * height,
          1 - 2 * (x * x + y * y),
          pz,
          ...(tints[item[TINT] ?? 0] ?? [0, 0, 0]).slice(0, 3),
          item[CELL] ?? 0,
        ],
        at
      );
      data.set(item.slice(FIRST_TEXTURE_NUMBER, CELL), at + 16);
      rates.set(
        SCROLLS.map((index) => item[index] ?? 0),
        (first + i) * SCROLL_FLOATS
      );
    });
    first += items.length;
  }
  return { data, runs, rates };
}

export function scrolled(out: Float32Array, rates: Float32Array, time: number): Float32Array {
  for (let i = 0; i < out.length; i++) out[i] = ((rates[i] ?? 0) * time) % 1;
  return out;
}
