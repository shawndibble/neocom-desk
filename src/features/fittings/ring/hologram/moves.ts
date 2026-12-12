import { MAX_BONES, placeBone, stillPose, unpackRuns, type Posed } from './pose';

const HEAD = 6;
const TURN_KEY = 5;
const SHIFT_KEY = 4;
const STRAIGHT = 0.9999995;
const CARRY_FIELDS = 4;
const CARRY_GROUP = 5;
const CARRY_LEAST = 0.000001;
const TURN = 2 * Math.PI;

export interface MoveEntry {
  unit: number;
  bones: number[][];
  vertices: number[];
  lights?: number[];
  cones?: number[];
  engines?: number[];
  carries?: number[];
}

export interface Riders {
  cones: number;
  engines: number;
}

const NO_RIDERS: Riders = { cones: 0, engines: 0 };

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

function carriedTurns(carries: unknown, count: number): Float64Array {
  const carried = new Float64Array(count * CARRY_FIELDS);
  if (!Array.isArray(carries) || carries.length % CARRY_GROUP !== 0) return carried;
  const listed = carries as unknown[];
  for (let from = 0; from < listed.length; from += CARRY_GROUP) {
    const [bone, x, y, z, angle] = listed.slice(from, from + CARRY_GROUP) as number[];
    const length = Math.hypot(x!, y!, z!);
    if (!Number.isInteger(bone) || bone! < 1 || bone! > count) continue;
    if (!Number.isFinite(angle) || !Number.isFinite(length) || length === 0) continue;
    carried.set([x! / length, y! / length, z! / length, angle!], (bone! - 1) * CARRY_FIELDS);
  }
  return carried;
}

function slowestCarry(carried: Float64Array): number {
  let slowest = 0;
  for (let at = 3; at < carried.length; at += CARRY_FIELDS) {
    const part = Math.abs(carried[at]!) % TURN;
    const wrapped = Math.min(part, TURN - part);
    if (wrapped > CARRY_LEAST && (slowest === 0 || wrapped < slowest)) slowest = wrapped;
  }
  return slowest;
}

function carriedBy(carried: Float64Array, at: number, loops: number, out: Float64Array): void {
  const half = ((loops * carried[at + 3]!) % TURN) / 2;
  const sine = Math.sin(half);
  out[0] = carried[at]! * sine;
  out[1] = carried[at + 1]! * sine;
  out[2] = carried[at + 2]! * sine;
  out[3] = Math.cos(half);
}

function turnOn(by: Float64Array, turn: Float64Array): void {
  const x = by[0]!;
  const y = by[1]!;
  const z = by[2]!;
  const w = by[3]!;
  const tx = turn[0]!;
  const ty = turn[1]!;
  const tz = turn[2]!;
  const tw = turn[3]!;
  turn[0] = w * tx + x * tw + y * tz - z * ty;
  turn[1] = w * ty - x * tz + y * tw + z * tx;
  turn[2] = w * tz + x * ty - y * tx + z * tw;
  turn[3] = w * tw - x * tx - y * ty - z * tz;
}

function swingAbout(
  by: Float64Array,
  shift: Float64Array,
  rest: ArrayLike<number>,
  restAt: number
): void {
  const x = by[0]!;
  const y = by[1]!;
  const z = by[2]!;
  const w = by[3]!;
  const rx = rest[restAt]!;
  const ry = rest[restAt + 1]!;
  const rz = rest[restAt + 2]!;
  const sx = shift[0]! - rx;
  const sy = shift[1]! - ry;
  const sz = shift[2]! - rz;
  const cx = y * sz - z * sy + w * sx;
  const cy = z * sx - x * sz + w * sy;
  const cz = x * sy - y * sx + w * sz;
  shift[0] = rx + sx + 2 * (y * cz - z * cy);
  shift[1] = ry + sy + 2 * (z * cx - x * cz);
  shift[2] = rz + sz + 2 * (x * cy - y * cx);
}

export function unpackMoves(
  entry: MoveEntry | null | undefined,
  vertices: number,
  lights: number,
  { cones, engines }: Riders = NO_RIDERS
): Posed | null {
  const runs = unpackRuns(entry, MAX_BONES, vertices, lights, isRow, [
    [entry?.cones, cones],
    [entry?.engines, engines],
  ]);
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
  const carried = carriedTurns(entry.carries, count);
  const more = new Float64Array(4);
  const placed = stillPose();
  const turn = new Float64Array(4);
  const shift = new Float64Array(3);
  const pose = (seconds: number | null) => {
    for (let i = 0; i < count; i++) {
      const start = starts[i]!;
      const duration = data[start + 3]!;
      const turns = data[start + 5]!;
      const shiftsFrom = start + HEAD + turns * TURN_KEY;
      const loops = seconds === null || duration === 0 ? 0 : Math.floor(seconds / duration);
      const within =
        seconds === null || duration === 0
          ? 0
          : Math.min(duration, Math.max(0, seconds - loops * duration));
      const at = within * (data[start + 4]! / (duration || 1));
      turnAt(data, start + HEAD, turns, at, turn);
      shiftAt(data, shiftsFrom, (starts[i + 1]! - shiftsFrom) / SHIFT_KEY, at, shift);
      if (loops > 0 && carried[i * CARRY_FIELDS + 3] !== 0) {
        carriedBy(carried, i * CARRY_FIELDS, loops, more);
        turnOn(more, turn);
        swingAbout(more, shift, data, shiftsFrom + 1);
      }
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
  return { ...runs, ...placed, moving: period > 0, period, carry: slowestCarry(carried), pose };
}
