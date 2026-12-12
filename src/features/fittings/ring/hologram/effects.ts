import { sum } from '@/engine/math';
import { scrolled } from './planes';

export const EFFECT_VERTEX_FLOATS = 8;
export const FLARE_FLOATS = 16;
const FRAME_FLOATS = 9;
const MAPS = 3;
const MASK = 2;

export interface EffectLayer<Texture> {
  mesh: number;
  first: number;
  count: number;
  facing: number;
  twoSided: number;
  clamp: number;
  maps: Texture[];
  frame: number[];
  color: number[];
  fresnel: number[];
  transforms: number[];
  scrolls: number[];
}

export interface EffectSet<Texture> {
  group: string;
  meshes: { vertices: number[]; indices: number[] }[];
  layers: EffectLayer<Texture>[];
  flares: number[][];
}

export interface PackedLayer<Texture> {
  first: number;
  count: number;
  facing: number;
  twoSided: boolean;
  mirrored: boolean;
  clamp: boolean;
  single: number;
  maps: [Texture, Texture, Texture];
  frame: Float32Array;
  origin: Float32Array;
  color: Float32Array;
  fresnel: Float32Array;
  transforms: Float32Array;
  rates: Float32Array;
  rests: Float32Array;
  offsets: Float32Array;
}

function volume([a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0]: number[]): number {
  return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
}

export function packEffects<Texture>(sets: readonly EffectSet<Texture>[]): {
  vertices: Float32Array;
  indices: Uint16Array;
  layers: PackedLayer<Texture>[];
  flares: Float32Array;
  flareCount: number;
} {
  const meshes = sets.flatMap((set) => set.meshes);
  const vertices = new Float32Array(sum(meshes.map((mesh) => mesh.vertices.length)));
  const indices = new Uint16Array(sum(meshes.map((mesh) => mesh.indices.length)));
  const layers: PackedLayer<Texture>[] = [];
  let vertexAt = 0;
  let indexAt = 0;
  for (const set of sets) {
    const firsts = set.meshes.map((mesh) => {
      const first = indexAt;
      const base = vertexAt / EFFECT_VERTEX_FLOATS;
      vertices.set(mesh.vertices, vertexAt);
      mesh.indices.forEach((index, i) => {
        indices[indexAt + i] = index + base;
      });
      vertexAt += mesh.vertices.length;
      indexAt += mesh.indices.length;
      return first;
    });
    for (const layer of set.layers) {
      const start = firsts[layer.mesh];
      const [first, last = first, mask] =
        layer.maps.length === 2 ? [layer.maps[0], undefined, layer.maps[1]] : layer.maps;
      if (start === undefined || first === undefined || mask === undefined) continue;
      layers.push({
        first: start + layer.first,
        count: layer.count,
        facing: layer.facing,
        twoSided: layer.twoSided === 1,
        mirrored: volume(layer.frame) < 0,
        clamp: layer.clamp === 1,
        single: layer.maps.length === 2 ? 1 : 0,
        maps: [first, last, mask],
        frame: Float32Array.from(layer.frame.slice(0, FRAME_FLOATS)),
        origin: Float32Array.from(layer.frame.slice(FRAME_FLOATS)),
        color: Float32Array.from(layer.color),
        fresnel: Float32Array.from(layer.fresnel),
        transforms: Float32Array.from(layer.transforms),
        rates: Float32Array.from(
          { length: MAPS * 2 },
          (_, i) => layer.scrolls[(i >> 1) * 4 + (i & 1)] ?? 0
        ),
        rests: Float32Array.from(
          { length: MAPS * 2 },
          (_, i) => layer.scrolls[(i >> 1) * 4 + 2 + (i & 1)] ?? 0
        ),
        offsets: new Float32Array(MAPS * 2),
      });
    }
  }
  const flares = sets.flatMap((set) => set.flares);
  return {
    vertices,
    indices,
    layers,
    flares: Float32Array.from(
      flares.flatMap((flare) => Array.from({ length: FLARE_FLOATS }, (_, i) => flare[i] ?? 0))
    ),
    flareCount: flares.length,
  };
}

export function layerOffsets(
  {
    rates,
    rests,
    offsets,
    clamp,
  }: Pick<PackedLayer<unknown>, 'rates' | 'rests' | 'offsets' | 'clamp'>,
  time: number
): Float32Array {
  scrolled(offsets, rates, time);
  for (let i = 0; i < offsets.length; i++) {
    if (clamp && i >= MASK * 2) offsets[i] = (rates[i] ?? 0) * time;
    offsets[i] = (offsets[i] ?? 0) + (rests[i] ?? 0);
  }
  return offsets;
}
