export const MAX_GLOWS = 16;
export const GLOW_FLOATS = 20;
const ROW_FLOATS = 12;
const [KIND, REPEATS, SCROLL_X, SCROLL_Y, TURN, OFFSET_X, OFFSET_Y, TINT] = [
  12, 13, 14, 15, 16, 17, 18, 19,
] as const;

export interface GlowSet<Texture> {
  maps: Texture[];
  items: number[][];
}

export interface PackedGlows<Texture> {
  maps: [mask: Texture, glow: Texture];
  count: number;
  rows: Float32Array;
  looks: Float32Array;
  hues: Float32Array;
  rates: Float32Array;
  offsets: Float32Array;
  moved: Float32Array;
}

const isDecal = (item: readonly number[]) =>
  item.length === GLOW_FLOATS && item.every((value) => Number.isFinite(value));

const isHue = (tint: readonly number[] | undefined): tint is number[] =>
  tint !== undefined &&
  tint.length >= 3 &&
  tint.slice(0, 3).every((value) => Number.isFinite(value));

export function packGlows<Texture>(
  sets: readonly GlowSet<Texture>[],
  tints: readonly number[][]
): PackedGlows<Texture>[] {
  const packed: PackedGlows<Texture>[] = [];
  let room = MAX_GLOWS;
  for (const { maps, items } of sets) {
    const [mask, glow] = maps;
    if (maps.length !== 2 || mask === undefined || glow === undefined) continue;
    const drawn = items.filter((item) => isDecal(item) && isHue(tints[item[TINT]!])).slice(0, room);
    if (drawn.length === 0) continue;
    room -= drawn.length;
    const set: PackedGlows<Texture> = {
      maps: [mask, glow],
      count: drawn.length,
      rows: new Float32Array(drawn.length * ROW_FLOATS),
      looks: new Float32Array(drawn.length * 4),
      hues: new Float32Array(drawn.length * 3),
      rates: new Float32Array(drawn.length * 3),
      offsets: new Float32Array(drawn.length * 2),
      moved: new Float32Array(drawn.length * 4),
    };
    drawn.forEach((item, i) => {
      set.rows.set(item.slice(0, ROW_FLOATS), i * ROW_FLOATS);
      set.looks.set(
        [item[KIND]!, item[REPEATS]!, Math.sign(item[SCROLL_X]!), Math.sign(item[SCROLL_Y]!)],
        i * 4
      );
      set.hues.set(tints[item[TINT]!]!.slice(0, 3), i * 3);
      set.rates.set([item[SCROLL_X]!, item[SCROLL_Y]!, item[TURN]!], i * 3);
      set.offsets.set([item[OFFSET_X]!, item[OFFSET_Y]!], i * 2);
    });
    moveGlows(set, 0);
    packed.push(set);
  }
  return packed;
}

export const slidPlace = (at: number, way: number, moved: number) => at + way * (moved - at);

const wrapped = (value: number) => value - Math.floor(value);

export function moveGlows(
  {
    count,
    rates,
    offsets,
    moved,
  }: Pick<PackedGlows<unknown>, 'count' | 'rates' | 'offsets' | 'moved'>,
  time: number
): Float32Array {
  for (let i = 0; i < count; i++) {
    const turn = rates[i * 3 + 2]! * time;
    moved[i * 4] = wrapped(rates[i * 3]! * time + offsets[i * 2]!);
    moved[i * 4 + 1] = wrapped(rates[i * 3 + 1]! * time + offsets[i * 2 + 1]!);
    moved[i * 4 + 2] = Math.cos(turn);
    moved[i * 4 + 3] = Math.sin(turn);
  }
  return moved;
}
