import { sum } from '@/engine/math';

export const PLANE_FLOATS = 32;
const TEXTURE_NUMBERS = 16;
const FIRST_TEXTURE_NUMBER = 9;
const CELL = FIRST_TEXTURE_NUMBER + TEXTURE_NUMBERS;
const TINT = CELL + 1;

export interface PlaneRun {
  first: number;
  count: number;
}

export function packPlanes(
  sets: readonly { items: readonly number[][] }[],
  tints: readonly number[][]
): { data: Float32Array; runs: PlaneRun[] } {
  const total = sum(sets.map((set) => set.items.length));
  const data = new Float32Array(total * PLANE_FLOATS);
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
    });
    first += items.length;
  }
  return { data, runs };
}
