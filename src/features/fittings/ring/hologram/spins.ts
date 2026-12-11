import { fillRuns } from './areaDraws';
import { MAX_BONES, placeBone, stillPose, type Posed } from './pose';

export const MAX_SPINS = Math.min(16, MAX_BONES);

const BONE_FIELDS = 7;
const TURN = 2 * Math.PI;

export interface SpinEntry {
  bones: number[][];
  vertices: number[];
  lights?: number[];
}

export function unpackSpins(
  entry: SpinEntry | null | undefined,
  vertices: number,
  lights: number
): Posed | null {
  if (!entry || !Array.isArray(entry.bones)) return null;
  const count = entry.bones.length;
  if (count === 0 || count > MAX_SPINS) return null;
  const rows = new Float64Array(count * BONE_FIELDS);
  for (let i = 0; i < count; i++) {
    const bone = entry.bones[i]!;
    if (bone.length !== BONE_FIELDS || !bone.every(Number.isFinite)) return null;
    const length = Math.hypot(bone[3]!, bone[4]!, bone[5]!) || 1;
    rows.set(bone, i * BONE_FIELDS);
    for (let axis = 3; axis < 6; axis++) rows[i * BONE_FIELDS + axis] = bone[axis]! / length;
  }
  const bones = new Uint8Array(vertices);
  const follows = new Uint8Array(lights);
  if (!fillRuns(entry.vertices, bones, 0, vertices)) return null;
  if (entry.lights !== undefined && !fillRuns(entry.lights, follows, 0, lights)) return null;
  const listed = (bone: number) => bone <= count;
  if (!bones.every(listed) || !follows.every(listed)) return null;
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
  return { bones, lights: follows, ...placed, moving: true, pose };
}
