import { MAX_BONES, placeBone, stillPose, unpackRuns, type Posed } from './pose';

const HEAD = 6;
const TURN_KEY = 5;
const SHIFT_KEY = 4;
const STRAIGHT = 0.9999995;

export interface MoveEntry {
  unit: number;
  bones: number[][];
  vertices: number[];
  lights?: number[];
}

const isCount = (value: number) => Number.isInteger(value) && value >= 0;

function keysRun(row: number[], from: number, count: number, size: number, steps: number) {
  let last = 0;
  for (let key = 0; key < count; key++) {
    const step = row[from + key * size]!;
    if (!isCount(step) || step < last || step > steps || (key === 0 && step !== 0)) return false;
    last = step;
  }
  return true;
}

function isRow(row: number[]): boolean {
  if (!Array.isArray(row) || row.length < HEAD + TURN_KEY + SHIFT_KEY) return false;
  if (!row.every(Number.isFinite)) return false;
  const duration = row[3]!;
  const steps = row[4]!;
  const turns = row[5]!;
  const shifts = (row.length - HEAD - turns * TURN_KEY) / SHIFT_KEY;
  if (!isCount(steps) || !isCount(turns) || !isCount(shifts) || turns < 1 || shifts < 1)
    return false;
  if (duration < 0 || duration > 0 !== steps > 0) return false;
  for (let key = 0; key < turns; key++) {
    const at = HEAD + key * TURN_KEY + 1;
    if (Math.hypot(row[at]!, row[at + 1]!, row[at + 2]!, row[at + 3]!) === 0) return false;
  }
  return (
    keysRun(row, HEAD, turns, TURN_KEY, steps) &&
    keysRun(row, HEAD + turns * TURN_KEY, shifts, SHIFT_KEY, steps)
  );
}

function keyBefore(data: ArrayLike<number>, from: number, count: number, size: number, at: number) {
  let key = 0;
  while (key + 1 < count && data[from + (key + 1) * size]! <= at) key += 1;
  return key;
}

const shareOf = (data: ArrayLike<number>, key: number, next: number, at: number) => {
  const span = data[next]! - data[key]!;
  return span > 0 ? Math.min(1, (at - data[key]!) / span) : 1;
};

export function turnAt(
  data: ArrayLike<number>,
  from: number,
  count: number,
  at: number,
  out: Float64Array
): void {
  const key = from + keyBefore(data, from, count, TURN_KEY, at) * TURN_KEY;
  const next = key + TURN_KEY;
  let x = data[key + 1]!;
  let y = data[key + 2]!;
  let z = data[key + 3]!;
  let w = data[key + 4]!;
  if (next < from + count * TURN_KEY) {
    const share = shareOf(data, key, next, at);
    const cosine =
      x * data[next + 1]! + y * data[next + 2]! + z * data[next + 3]! + w * data[next + 4]!;
    const sign = cosine < 0 ? -1 : 1;
    const near = Math.min(1, Math.abs(cosine));
    let start = 1 - share;
    let end = sign * share;
    if (near <= STRAIGHT) {
      const angle = Math.acos(near);
      start = Math.sin((1 - share) * angle) / Math.sin(angle);
      end = (sign * Math.sin(share * angle)) / Math.sin(angle);
    }
    x = x * start + data[next + 1]! * end;
    y = y * start + data[next + 2]! * end;
    z = z * start + data[next + 3]! * end;
    w = w * start + data[next + 4]! * end;
    const length = Math.hypot(x, y, z, w);
    x /= length;
    y /= length;
    z /= length;
    w /= length;
  }
  out[0] = x;
  out[1] = y;
  out[2] = z;
  out[3] = w;
}

export function shiftAt(
  data: ArrayLike<number>,
  from: number,
  count: number,
  at: number,
  out: Float64Array
): void {
  const key = from + keyBefore(data, from, count, SHIFT_KEY, at) * SHIFT_KEY;
  const next = key + SHIFT_KEY;
  const share = next < from + count * SHIFT_KEY ? shareOf(data, key, next, at) : 0;
  for (let axis = 1; axis < SHIFT_KEY; axis++) {
    const value = data[key + axis]!;
    out[axis - 1] = share > 0 ? value + (data[next + axis]! - value) * share : value;
  }
}

export function unpackMoves(
  entry: MoveEntry | null | undefined,
  vertices: number,
  lights: number
): Posed | null {
  const runs = unpackRuns(entry, MAX_BONES, vertices, lights, isRow);
  if (!entry || runs === null) return null;
  const { unit } = entry;
  if (!(Number.isFinite(unit) && unit > 0)) return null;
  const count = entry.bones.length;
  const starts = new Int32Array(count + 1);
  entry.bones.forEach((row, i) => {
    starts[i + 1] = starts[i]! + row.length;
  });
  const data = new Float64Array(starts[count]!);
  entry.bones.forEach((row, i) => {
    const start = starts[i]!;
    const shiftsFrom = HEAD + row[5]! * TURN_KEY;
    data.set(row, start);
    for (let at = HEAD + 1; at < shiftsFrom; at += TURN_KEY) {
      const length = Math.hypot(row[at]!, row[at + 1]!, row[at + 2]!, row[at + 3]!);
      for (let field = 0; field < 4; field++) data[start + at + field] = row[at + field]! / length;
    }
    for (let at = shiftsFrom; at < row.length; at += SHIFT_KEY) {
      for (let field = 1; field < 4; field++) data[start + at + field] = row[at + field]! * unit;
    }
  });
  const placed = stillPose();
  const turn = new Float64Array(4);
  const shift = new Float64Array(3);
  const pose = (seconds: number | null) => {
    for (let i = 0; i < count; i++) {
      const start = starts[i]!;
      const duration = data[start + 3]!;
      const turns = data[start + 5]!;
      const shiftsFrom = start + HEAD + turns * TURN_KEY;
      const at =
        seconds === null || duration === 0
          ? 0
          : (((seconds % duration) + duration) % duration) * (data[start + 4]! / duration);
      turnAt(data, start + HEAD, turns, at, turn);
      shiftAt(data, shiftsFrom, (starts[i + 1]! - shiftsFrom) / SHIFT_KEY, at, shift);
      const px = data[start]!;
      const py = data[start + 1]!;
      const pz = data[start + 2]!;
      placeBone(
        placed,
        i + 1,
        turn[0]!,
        turn[1]!,
        turn[2]!,
        turn[3]!,
        px,
        py,
        pz,
        px + shift[0]!,
        py + shift[1]!,
        pz + shift[2]!
      );
    }
  };
  pose(null);
  const period = Math.max(...entry.bones.map((row) => row[3]!));
  return { ...runs, ...placed, moving: period > 0, period, pose };
}
