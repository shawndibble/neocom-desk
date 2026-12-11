export const MAX_SPINS = 16;

const BONE_FIELDS = 7;
const MAX_LIGHTS = 64;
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

function unpackRuns(runs: unknown, count: number, most: number): Uint8Array | null {
  if (!Array.isArray(runs) || runs.length % 2 !== 0) return null;
  const bones = new Uint8Array(most);
  let at = 0;
  for (let run = 0; run < runs.length; run += 2) {
    const bone: unknown = runs[run];
    const length: unknown = runs[run + 1];
    if (!Number.isInteger(bone) || (bone as number) < 0 || (bone as number) > count) return null;
    if (!Number.isInteger(length) || (length as number) < 0) return null;
    if (at + (length as number) > most) return null;
    bones.fill(bone as number, at, at + (length as number));
    at += length as number;
  }
  return bones.subarray(0, at);
}

export function unpackSpins(entry: SpinEntry | null | undefined, vertices: number): Spins | null {
  if (!entry || !Array.isArray(entry.bones) || !Array.isArray(entry.vertices)) return null;
  const count = entry.bones.length;
  if (count === 0 || count > MAX_SPINS || entry.vertices.length % 2 !== 0) return null;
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
  const bones = unpackRuns(entry.vertices, count, vertices);
  const lights = unpackRuns(entry.lights ?? [], count, MAX_LIGHTS);
  if (bones?.length !== vertices || lights === null) return null;
  return { bones, lights, pivots, turns, rates };
}

export function turnSpins({ turns, rates }: Spins, seconds: number | null): void {
  for (let i = 1; i < rates.length; i++) {
    const angle = seconds === null ? 0 : (rates[i]! * seconds) % TURN;
    turns[i * 4 + 3] = angle < 0 ? angle + TURN : angle;
  }
}
