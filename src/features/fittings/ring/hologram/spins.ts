import { MAX_SPINS, placeBone, stillPose, unpackRuns, type Posed } from './pose';

const BONE_FIELDS = 7;
const TURN = 2 * Math.PI;

export interface SpinEntry {
  bones: number[][];
  vertices: number[];
  lights?: number[];
}

const isRow = (row: number[]) =>
  Array.isArray(row) && row.length === BONE_FIELDS && row.every(Number.isFinite);

export function unpackSpins(
  entry: SpinEntry | null | undefined,
  vertices: number,
  lights: number
): Posed | null {
  const runs = unpackRuns(entry, MAX_SPINS, vertices, lights, isRow);
  if (!entry || runs === null) return null;
  const count = entry.bones.length;
  const rows = new Float64Array(count * BONE_FIELDS);
  let slowest = Infinity;
  for (let i = 0; i < count; i++) {
    const bone = entry.bones[i]!;
    const length = Math.hypot(bone[3]!, bone[4]!, bone[5]!) || 1;
    rows.set(bone, i * BONE_FIELDS);
    for (let axis = 3; axis < 6; axis++) rows[i * BONE_FIELDS + axis] = bone[axis]! / length;
    if (bone[6] !== 0) slowest = Math.min(slowest, Math.abs(bone[6]!));
  }
  const placed = stillPose();
  const pose = (seconds: number | null) => {
    for (let i = 0; i < count; i++) {
      const at = i * BONE_FIELDS;
      const half = seconds === null ? 0 : ((rows[at + 6]! * seconds) % TURN) / 2;
      const sine = Math.sin(half);
      placeBone(
        placed,
        i + 1,
        rows[at + 3]! * sine,
        rows[at + 4]! * sine,
        rows[at + 5]! * sine,
        Math.cos(half),
        rows[at]!,
        rows[at + 1]!,
        rows[at + 2]!,
        rows[at]!,
        rows[at + 1]!,
        rows[at + 2]!
      );
    }
  };
  pose(null);
  const period = Number.isFinite(slowest) ? TURN / slowest : 0;
  return { ...runs, ...placed, moving: true, period, pose };
}
