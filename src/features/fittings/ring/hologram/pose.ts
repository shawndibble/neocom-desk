export const MAX_BONES = 48;

const TURN_FIELDS = 4;
const SHIFT_FIELDS = 3;

export interface Posed {
  bones: Uint8Array;
  lights: Uint8Array;
  turns: Float32Array;
  shifts: Float32Array;
  moving: boolean;
  pose: (seconds: number | null) => void;
}

export function stillPose(): Pick<Posed, 'turns' | 'shifts'> {
  const turns = new Float32Array((MAX_BONES + 1) * TURN_FIELDS);
  for (let i = TURN_FIELDS - 1; i < turns.length; i += TURN_FIELDS) turns[i] = 1;
  return { turns, shifts: new Float32Array((MAX_BONES + 1) * SHIFT_FIELDS) };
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
