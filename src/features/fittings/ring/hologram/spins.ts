import { fillRuns } from './areaDraws';

export const MAX_SPINS = 16;

const BONE_FIELDS = 7;
const TURN = 2 * Math.PI;

export interface SpinEntry {
  bones: number[][];
  vertices: number[];
  lights?: number[];
}

export interface Spins {
  bones: Uint8Array;
  lights: Uint8Array;
  pivots: Float32Array;
  turns: Float32Array;
  rates: Float64Array;
}

export function unpackSpins(
  entry: SpinEntry | null | undefined,
  vertices: number,
  lights: number
): Spins | null {
  if (!entry || !Array.isArray(entry.bones)) return null;
  const count = entry.bones.length;
  if (count === 0 || count > MAX_SPINS) return null;
  const pivots = new Float32Array((MAX_SPINS + 1) * 3);
  const turns = new Float32Array((MAX_SPINS + 1) * 4);
  const rates = new Float64Array(MAX_SPINS + 1);
  for (let i = 0; i < count; i++) {
    const bone = entry.bones[i]!;
    if (bone.length !== BONE_FIELDS || !bone.every(Number.isFinite)) return null;
    pivots.set(bone.slice(0, 3), (i + 1) * 3);
    turns.set(bone.slice(3, 6), (i + 1) * 4);
    rates[i + 1] = bone[6]!;
  }
  const bones = new Uint8Array(vertices);
  const follows = new Uint8Array(lights);
  if (!fillRuns(entry.vertices, bones, 0, vertices)) return null;
  if (entry.lights !== undefined && !fillRuns(entry.lights, follows, 0, lights)) return null;
  const listed = (bone: number) => bone <= count;
  if (!bones.every(listed) || !follows.every(listed)) return null;
  return { bones, lights: follows, pivots, turns, rates };
}

export function turnSpins({ turns, rates }: Spins, seconds: number | null): void {
  for (let i = 1; i < rates.length; i++) {
    const angle = seconds === null ? 0 : (rates[i]! * seconds) % TURN;
    turns[i * 4 + 3] = angle < 0 ? angle + TURN : angle;
  }
}
