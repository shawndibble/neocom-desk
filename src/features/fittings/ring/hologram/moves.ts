import { fillRuns } from './areaDraws';
import { MAX_BONES, placeBone, stillPose, type Posed } from './pose';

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

function keyBefore(data: Float64Array, from: number, count: number, size: number, at: number) {
  let key = 0;
  while (key + 1 < count && data[from + (key + 1) * size]! <= at) key += 1;
  return key;
}

export function unpackMoves(
  entry: MoveEntry | null | undefined,
  vertices: number,
  lights: number
): Posed | null {
  if (!entry || !Array.isArray(entry.bones)) return null;
  const { unit } = entry;
  const count = entry.bones.length;
  if (count === 0 || count > MAX_BONES || !(Number.isFinite(unit) && unit > 0)) return null;
  if (!entry.bones.every(isRow)) return null;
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
  const bones = new Uint8Array(vertices);
  const follows = new Uint8Array(lights);
  if (!fillRuns(entry.vertices, bones, 0, vertices)) return null;
  if (entry.lights !== undefined && !fillRuns(entry.lights, follows, 0, lights)) return null;
  const listed = (bone: number) => bone <= count;
  if (!bones.every(listed) || !follows.every(listed)) return null;
  const placed = stillPose();
  const pose = (seconds: number | null) => {
    for (let i = 0; i < count; i++) {
      const start = starts[i]!;
      const duration = data[start + 3]!;
      const turns = data[start + 5]!;
      const turnsFrom = start + HEAD;
      const shiftsFrom = turnsFrom + turns * TURN_KEY;
      const shifts = (starts[i + 1]! - shiftsFrom) / SHIFT_KEY;
      const at =
        seconds === null || duration === 0
          ? 0
          : (((seconds % duration) + duration) % duration) * (data[start + 4]! / duration);

      const turn = turnsFrom + keyBefore(data, turnsFrom, turns, TURN_KEY, at) * TURN_KEY;
      let x = data[turn + 1]!;
      let y = data[turn + 2]!;
      let z = data[turn + 3]!;
      let w = data[turn + 4]!;
      if (turn + TURN_KEY < shiftsFrom) {
        const next = turn + TURN_KEY;
        const span = data[next]! - data[turn]!;
        const share = span > 0 ? (at - data[turn]!) / span : 1;
        const cosine =
          x * data[next + 1]! + y * data[next + 2]! + z * data[next + 3]! + w * data[next + 4]!;
        const sign = cosine < 0 ? -1 : 1;
        const near = Math.min(1, Math.abs(cosine));
        let from = 1 - share;
        let to = sign * share;
        if (near <= STRAIGHT) {
          const angle = Math.acos(near);
          from = Math.sin((1 - share) * angle) / Math.sin(angle);
          to = (sign * Math.sin(share * angle)) / Math.sin(angle);
        }
        x = x * from + data[next + 1]! * to;
        y = y * from + data[next + 2]! * to;
        z = z * from + data[next + 3]! * to;
        w = w * from + data[next + 4]! * to;
        const length = Math.hypot(x, y, z, w);
        x /= length;
        y /= length;
        z /= length;
        w /= length;
      }

      const shift = shiftsFrom + keyBefore(data, shiftsFrom, shifts, SHIFT_KEY, at) * SHIFT_KEY;
      let sx = data[shift + 1]!;
      let sy = data[shift + 2]!;
      let sz = data[shift + 3]!;
      if (shift + SHIFT_KEY < starts[i + 1]!) {
        const next = shift + SHIFT_KEY;
        const span = data[next]! - data[shift]!;
        const share = span > 0 ? (at - data[shift]!) / span : 1;
        sx += (data[next + 1]! - sx) * share;
        sy += (data[next + 2]! - sy) * share;
        sz += (data[next + 3]! - sz) * share;
      }
      const px = data[start]!;
      const py = data[start + 1]!;
      const pz = data[start + 2]!;
      placeBone(placed, i + 1, x, y, z, w, px, py, pz, px + sx, py + sy, pz + sz);
    }
  };
  pose(null);
  const moving = entry.bones.some((row) => row[3]! > 0);
  return { bones, lights: follows, ...placed, moving, pose };
}
