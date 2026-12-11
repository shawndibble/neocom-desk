export const MAX_SPINS = 16;

const BONE_FIELDS = 7;
const TURN = 2 * Math.PI;

export interface SpinEntry {
  bones: number[][];
  vertices: number[];
}

export interface Spins {
  bones: Uint8Array;
  pivots: Float32Array;
  turns: Float32Array;
  rates: Float64Array;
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
  const bones = new Uint8Array(vertices);
  let at = 0;
  for (let run = 0; run < entry.vertices.length; run += 2) {
    const bone = entry.vertices[run]!;
    const length = entry.vertices[run + 1]!;
    if (!Number.isInteger(bone) || bone < 0 || bone > count) return null;
    if (!Number.isInteger(length) || length < 0 || at + length > vertices) return null;
    bones.fill(bone, at, at + length);
    at += length;
  }
  return at === vertices ? { bones, pivots, turns, rates } : null;
}

export function turnSpins({ turns, rates }: Spins, seconds: number | null): void {
  for (let i = 1; i < rates.length; i++) {
    const angle = seconds === null ? 0 : (rates[i]! * seconds) % TURN;
    turns[i * 4 + 3] = angle < 0 ? angle + TURN : angle;
  }
}
