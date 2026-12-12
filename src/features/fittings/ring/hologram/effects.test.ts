import { describe, expect, it } from 'vitest';
import {
  EFFECT_VERTEX_FLOATS,
  layerOffsets,
  FLARE_FLOATS,
  packEffects,
  type EffectLayer,
  type EffectSet,
} from './effects';

const vertex = (x: number) => [x, 0, 0, 0, 1, 0, 0.5, 0.5];
const layer = (over: Partial<EffectLayer<string>> = {}): EffectLayer<string> => ({
  mesh: 0,
  first: 0,
  count: 3,
  facing: 0,
  twoSided: 0,
  clamp: 0,
  maps: ['a', 'b', 'm'],
  frame: [1, 0, 0, 0, 1, 0, 0, 0, 1, 4, 5, 6],
  color: [0.2, 0.6, 0.7],
  fresnel: [0.1, 3, 0.5],
  transforms: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
  scrolls: [0, -0.14, 0, 0, 0, 0.1, 0, 0, 0, 0, 0, 0],
  ...over,
});
const set = (over: Partial<EffectSet<string>> = {}): EffectSet<string> => ({
  group: 'primary',
  meshes: [{ vertices: [...vertex(1), ...vertex(2), ...vertex(3)], indices: [0, 1, 2] }],
  layers: [layer()],
  flares: [],
  ...over,
});

describe('packEffects', () => {
  it('joins every mesh into one buffer, each layer pointing at its own triangles', () => {
    const second = set({
      meshes: [
        { vertices: [...vertex(4), ...vertex(5), ...vertex(6)], indices: [0, 1, 2] },
        { vertices: [...vertex(7), ...vertex(8), ...vertex(9)], indices: [2, 1, 0, 0, 1, 2] },
      ],
      layers: [layer({ mesh: 1, first: 3 }), layer({ mesh: 0 })],
    });
    const { vertices, indices, layers } = packEffects([set(), second]);
    expect(vertices).toHaveLength(9 * EFFECT_VERTEX_FLOATS);
    expect([...vertices.filter((_, i) => i % EFFECT_VERTEX_FLOATS === 0)]).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect([...indices]).toEqual([0, 1, 2, 3, 4, 5, 8, 7, 6, 6, 7, 8]);
    expect(layers.map(({ first, count }) => [first, count])).toEqual([
      [0, 3],
      [9, 3],
      [3, 3],
    ]);
  });

  it('splits the frame into its turn and its place, and keeps the shader values', () => {
    const [packed] = packEffects([
      set({ layers: [layer({ facing: 1, twoSided: 1, clamp: 1 })] }),
    ]).layers;
    expect([...packed!.frame]).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    expect([...packed!.origin]).toEqual([4, 5, 6]);
    expect(packed).toMatchObject({
      facing: 1,
      twoSided: true,
      clamp: true,
      mirrored: false,
      single: 0,
      maps: ['a', 'b', 'm'],
    });
    expect(packed!.fresnel[1]).toBe(3);
    expect([...packed!.rates].map((rate) => Math.round(rate * 100))).toEqual([0, -14, 0, 10, 0, 0]);
    expect(packed!.offsets).toHaveLength(6);
    expect(packed!.transforms).toHaveLength(12);
    expect(packed!.color[0]).toBeCloseTo(0.2);
  });

  it('gives a one-map layer its map twice, and marks a mirrored frame', () => {
    const [packed] = packEffects([
      set({
        layers: [layer({ maps: ['a', 'm'], frame: [-1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] })],
      }),
    ]).layers;
    expect(packed).toMatchObject({ single: 1, maps: ['a', 'a', 'm'], mirrored: true });
  });

  it('leaves out a layer whose mesh or maps are missing, and packs the flares', () => {
    const packed = packEffects([
      set({
        layers: [layer({ mesh: 3 }), layer({ maps: ['a'] })],
        flares: [
          [1, 2, 3, 0.5, 0.25, 0.1, 0.2, 0.3],
          [4, 5, 6, 0.5, 0.25, 0.1, 0.2, 0.3],
        ],
      }),
    ]);
    expect(packed.layers).toEqual([]);
    expect(packed.flareCount).toBe(2);
    expect(packed.flares).toHaveLength(2 * FLARE_FLOATS);
    expect([...packed.flares.slice(FLARE_FLOATS, FLARE_FLOATS + 3)]).toEqual([4, 5, 6]);
    expect([...packed.flares.slice(8, FLARE_FLOATS)]).toEqual(new Array(8).fill(0));
    expect(packEffects([])).toMatchObject({ layers: [], flareCount: 0 });
  });
});

describe('layerOffsets', () => {
  const packed = (over: Partial<EffectLayer<string>>) =>
    packEffects([set({ layers: [layer(over)] })]).layers[0]!;

  it('wraps each scroll to a part of a turn and adds where it rests', () => {
    const drawn = packed({ scrolls: [0.5, 0.25, 0.125, 0, 0, 0, 0, 0.5, -0.5, 0, 0, 0] });
    const offsets = layerOffsets(drawn, 7);
    expect(offsets).toBe(drawn.offsets);
    expect([...offsets]).toEqual([0.625, 0.75, 0, 0.5, -0.5, 0]);
  });

  it('lets a clamped mask run off its edge for good', () => {
    const drawn = packed({ clamp: 1, scrolls: [0.5, 0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0, 0] });
    expect([...layerOffsets(drawn, 7)]).toEqual([0.5, 0, 0, 0, 3.5, 0]);
  });
});
