import { fillRuns } from './areaDraws';

export const MAX_BONES = 64;
export const MAX_SPINS = 16;
export const MAX_LIGHT_BONES = 16;

const TURN_FIELDS = 4;
const SHIFT_FIELDS = 3;

export interface Posed {
  bones: Uint8Array;
  lights: Uint8Array;
  turns: Float32Array;
  shifts: Float32Array;
  moving: boolean;
  period: number;
  carry?: number;
  pose: (seconds: number | null) => void;
}

export function stillPose(bones = MAX_BONES): Pick<Posed, 'turns' | 'shifts'> {
  const turns = new Float32Array((bones + 1) * TURN_FIELDS);
  for (let i = TURN_FIELDS - 1; i < turns.length; i += TURN_FIELDS) turns[i] = 1;
  return { turns, shifts: new Float32Array((bones + 1) * SHIFT_FIELDS) };
}

export function liveness(alive: boolean, posed: Pick<Posed, 'moving'> | null) {
  return { animating: alive, posing: alive && posed !== null && posed.moving };
}

interface Runs {
  bones: unknown;
  vertices: unknown;
  lights?: unknown;
}

export function unpackRuns(
  entry: Runs | null | undefined,
  most: number,
  vertices: number,
  lights: number,
  isRow: (row: number[]) => boolean,
  riders: readonly (readonly [runs: unknown, count: number])[] = []
): Pick<Posed, 'bones' | 'lights'> | null {
  if (!entry || !Array.isArray(entry.bones)) return null;
  const rows = entry.bones as number[][];
  if (rows.length === 0 || rows.length > most || !rows.every(isRow)) return null;
  const bones = new Uint8Array(vertices);
  const follows = new Uint8Array(riders.reduce((sum, [, count]) => sum + count, lights));
  if (!fillRuns(entry.vertices, bones, 0, vertices)) return null;
  if (entry.lights !== undefined && !fillRuns(entry.lights, follows, 0, lights)) return null;
  let at = lights;
  for (const [runs, count] of riders) {
    if (runs !== undefined && !fillRuns(runs, follows, at, at + count)) return null;
    at += count;
  }
  const listed = (bone: number) => bone <= rows.length;
  if (!bones.every(listed) || !follows.every(listed)) return null;
  return { bones, lights: follows };
}

export function lightSlots(follows: Uint8Array, most = MAX_LIGHT_BONES) {
  const slots = new Uint8Array(follows.length);
  const bones: number[] = [];
  follows.forEach((bone, light) => {
    if (bone === 0) return;
    let slot = bones.indexOf(bone);
    if (slot < 0 && bones.length < most) slot = bones.push(bone) - 1;
    slots[light] = slot + 1;
  });
  return { slots, bones: Uint8Array.from(bones) };
}

export function copyBones(
  from: Pick<Posed, 'turns' | 'shifts'>,
  bones: Uint8Array,
  into: Pick<Posed, 'turns' | 'shifts'>
): void {
  for (let slot = 0; slot < bones.length; slot++) {
    const bone = bones[slot]!;
    for (let field = 0; field < TURN_FIELDS; field++)
      into.turns[(slot + 1) * TURN_FIELDS + field] = from.turns[bone * TURN_FIELDS + field]!;
    for (let field = 0; field < SHIFT_FIELDS; field++)
      into.shifts[(slot + 1) * SHIFT_FIELDS + field] = from.shifts[bone * SHIFT_FIELDS + field]!;
  }
}

const CARRY_STEP = Math.PI / 4;
const CARRY_STEPS = 7;

export function loopTimes({ period, carry = 0 }: Pick<Posed, 'period' | 'carry'>) {
  if (!(period > 0)) return [null];
  const times: (number | null)[] = [null, period / 3, (2 * period) / 3];
  if (!(carry > 0)) return times;
  const stride = Math.max(1, Math.round(CARRY_STEP / carry));
  for (let step = 1; step <= CARRY_STEPS; step++) times.push(step * stride * period);
  return times;
}

export function posedReach(
  placings: Float32Array[],
  stride: number,
  centre: ArrayLike<number>
): number {
  let reach = 0;
  for (const placed of placings)
    for (let i = 0; i < placed.length; i += stride)
      reach = Math.max(
        reach,
        Math.hypot(
          placed[i]! - centre[0]!,
          placed[i + 1]! - centre[1]!,
          placed[i + 2]! - centre[2]!
        )
      );
  return reach;
}

export function placeBone(
  { turns, shifts }: Pick<Posed, 'turns' | 'shifts'>,
  bone: number,
  x: number,
  y: number,
  z: number,
  w: number,
  px: number,
  py: number,
  pz: number,
  sx: number,
  sy: number,
  sz: number
): void {
  const cx = y * pz - z * py + w * px;
  const cy = z * px - x * pz + w * py;
  const cz = x * py - y * px + w * pz;
  turns[bone * TURN_FIELDS] = x;
  turns[bone * TURN_FIELDS + 1] = y;
  turns[bone * TURN_FIELDS + 2] = z;
  turns[bone * TURN_FIELDS + 3] = w;
  shifts[bone * SHIFT_FIELDS] = sx - px - 2 * (y * cz - z * cy);
  shifts[bone * SHIFT_FIELDS + 1] = sy - py - 2 * (z * cx - x * cz);
  shifts[bone * SHIFT_FIELDS + 2] = sz - pz - 2 * (x * cy - y * cx);
}

export function placedVertices(
  { bones, turns, shifts }: Posed,
  vertexData: Float32Array,
  stride: number
): Float32Array<ArrayBuffer> {
  const placed = new Float32Array(vertexData);
  for (let i = 0; i < bones.length; i++) {
    const bone = bones[i]!;
    if (bone === 0) continue;
    const x = turns[bone * TURN_FIELDS]!;
    const y = turns[bone * TURN_FIELDS + 1]!;
    const z = turns[bone * TURN_FIELDS + 2]!;
    const w = turns[bone * TURN_FIELDS + 3]!;
    const px = vertexData[i * stride]!;
    const py = vertexData[i * stride + 1]!;
    const pz = vertexData[i * stride + 2]!;
    const cx = y * pz - z * py + w * px;
    const cy = z * px - x * pz + w * py;
    const cz = x * py - y * px + w * pz;
    placed[i * stride] = px + 2 * (y * cz - z * cy) + shifts[bone * SHIFT_FIELDS]!;
    placed[i * stride + 1] = py + 2 * (z * cx - x * cz) + shifts[bone * SHIFT_FIELDS + 1]!;
    placed[i * stride + 2] = pz + 2 * (x * cy - y * cx) + shifts[bone * SHIFT_FIELDS + 2]!;
  }
  return placed;
}
