import { describe, expect, it } from 'vitest';
import { GLOW_FLOATS, MAX_GLOWS, pickGlows } from './hologramGlows.mjs';
import { planeEntries, planeTextures } from './hologramPlanes.mjs';
import * as client from '../../src/features/fittings/ring/hologram/glows.ts';

const maps = (name) => [
  { name: 'DecalGlowMap', resFilePath: `res:/${name}_g.dds` },
  { name: 'DecalTransparencyMap', resFilePath: `res:/${name}_t.dds` },
];
const parameter = (name, value) => ({ name, value });
const ring = (extra = {}) => ({
  name: 'GlowRotation_FU',
  usage: 4,
  glowColorType: 14,
  boneIndex: 10,
  position: [10, 0, 0],
  rotation: [0, 0, 0, 1],
  scaling: [2, 4, 6],
  parameters: [
    parameter('DecalTextureScaling', [0, 0.25, 0.5, 2.5]),
    parameter('DecalIntensityData', [0.5, 0, 0, 0]),
    parameter('DecalTextureOffset', [0.125, 0.75, 0, 1]),
  ],
  textures: maps('cylinder'),
  ...extra,
});
const bar = (extra = {}) => ({
  name: 'Dronebay_Airlock',
  usage: 5,
  glowColorType: 12,
  position: [0, 0, 0],
  rotation: [0, 0, 0, 1],
  scaling: [1, 1, 1],
  parameters: [
    parameter('DecalTextureScaling', [0, 0.5, 0, 0]),
    parameter('DecalIntensityData', [0.5, 0, 0, 0]),
    { name: 'DecalTextureOffset' },
  ],
  textures: maps('gradient'),
  ...extra,
});
const primary = (items) => [{ name: 'primary', items }];

describe('pickGlows', () => {
  it('holds as many decals, of as many numbers, as the ring reads', () => {
    expect([MAX_GLOWS, GLOW_FLOATS]).toEqual([client.MAX_GLOWS, client.GLOW_FLOATS]);
  });

  it('leaves out a mirrored box, whose lit side the ring would get wrong, and counts it', () => {
    const picked = pickGlows(
      [
        {
          name: 'primary',
          items: [bar({ scaling: [-1, 1, 1] }), ring({ scaling: [2, 4, -6] }), ring()],
        },
      ],
      [0, 0, 0],
      1
    );
    expect(picked.mirrored).toBe(2);
    expect(picked.sets.flatMap((set) => set.items)).toHaveLength(1);
  });

  it('writes a ring as its box, its kind, its repeats, its scroll and turn rates, its offset and its tint', () => {
    const picked = pickGlows(primary([ring()]), [0, 0, 0], 10);
    expect(picked.sets).toEqual([
      {
        maps: ['res:/cylinder_t.dds', 'res:/cylinder_g.dds'],
        items: [
          [
            2.5, 0, 0, -2, 0, 1.25, 0, 0.5, 0, 0, 0.83333, 0.5, 1, 2.5, 0, 0.25, 0.5, 0.125, 0.75,
            0,
          ],
        ],
      },
    ]);
    expect(picked.sets[0].items[0]).toHaveLength(GLOW_FLOATS);
    expect(picked.tints).toEqual([{ type: 14, intensity: 0.5, saturation: 1 }]);
    expect(picked.dropped).toBe(0);
  });

  it('squares the intensity of a flat glow decal, as its shader does, and marks it flat', () => {
    const picked = pickGlows(primary([bar()]), [0, 0, 0], 1);
    expect(picked.sets[0].items[0].slice(12)).toEqual([0, 0, 0, 0.5, 0, 0, 0, 0]);
    expect(picked.tints).toEqual([{ type: 12, intensity: 0.25, saturation: 1 }]);
  });

  it('reads a decal without parameters as still, unrepeated and at full intensity', () => {
    const picked = pickGlows(primary([bar({ parameters: undefined })]), [0, 0, 0], 1);
    expect(picked.sets[0].items[0].slice(12)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(picked.tints).toEqual([{ type: 12, intensity: 1, saturation: 1 }]);
  });

  it('groups the decals by their pair of maps and shares a tint between like decals', () => {
    const items = [ring(), bar(), ring({ name: 'GlowRotation_FL' })];
    const picked = pickGlows(primary(items), [0, 0, 0], 1);
    expect(picked.sets.map((set) => [set.maps[0], set.items.length])).toEqual([
      ['res:/cylinder_t.dds', 2],
      ['res:/gradient_t.dds', 1],
    ]);
    expect(picked.sets.map((set) => set.items.map((item) => item.at(-1)))).toEqual([[0, 0], [1]]);
    expect(picked.tints).toHaveLength(2);
  });

  it('keeps only glow decals that are on at rest, placed, readable and have both maps', () => {
    const sets = [
      {
        name: 'primary',
        items: [
          ring(),
          ring({ usage: 6 }),
          ring({ usage: undefined }),
          ring({ position: undefined }),
          ring({ scaling: [1, 0, 1] }),
          ring({ unreadable: true }),
          ring({ textures: maps('cylinder').slice(0, 1) }),
        ],
      },
      { name: 'glacial_2026', visibilityGroup: 'glacial_2026', items: [ring()] },
      { name: 'extras', items: [bar()] },
    ];
    const picked = pickGlows(sets, [0, 0, 0], 1);
    expect(picked.sets.map((set) => set.items.length)).toEqual([1, 1]);
  });

  it('counts the decals past the most a hull may carry', () => {
    const items = Array.from({ length: MAX_GLOWS + 3 }, () => ring());
    const picked = pickGlows(primary(items), [0, 0, 0], 1);
    expect(picked.sets[0].items).toHaveLength(MAX_GLOWS);
    expect(picked.dropped).toBe(3);
  });

  it('gives nothing for a hull without glow decals', () => {
    expect(pickGlows([], [0, 0, 0], 1)).toEqual({
      sets: [],
      tints: [],
      dropped: 0,
      mirrored: 0,
    });
  });
});

describe('glow decals through the plane entries', () => {
  const picks = { oreba3_t2: pickGlows(primary([ring(), bar()]), [0, 0, 0], 1) };
  const files = new Map([
    ['res:/cylinder_t.dds', 'cylinder_t-aa.11'],
    ['res:/cylinder_g.dds', 'cylinder_g-bb.22'],
    ['res:/gradient_t.dds', 'gradient_t-cc.33'],
    ['res:/gradient_g.dds', 'gradient_g-dd.44'],
  ]);
  const types = [['oreba3_t2', 'prospecting']];
  const colors = { prospecting: { Hull: [0.4, 0.8, 1.2], Reactor: [0.2, 0.4, 0.6] } };

  it('lists the four textures once', () => {
    expect(planeTextures(Object.values(picks))).toEqual([...files.keys()]);
  });

  it('names the converted files and colours each tint from the faction, times its intensity', () => {
    const { planes, tints, problems } = planeEntries(picks, files, types, colors, {}, 'glow decal');
    expect(planes.oreba3_t2.map((set) => set.maps)).toEqual([
      ['cylinder_t-aa.11', 'cylinder_g-bb.22'],
      ['gradient_t-cc.33', 'gradient_g-dd.44'],
    ]);
    expect(tints).toEqual({
      oreba3_t2__prospecting: [
        [0.1, 0.2, 0.3],
        [0.1, 0.2, 0.3],
      ],
    });
    expect(problems).toEqual([]);
  });

  it('names the kind of set in its problem lines', () => {
    const { problems } = planeEntries(picks, new Map(), types, {}, {}, 'glow decal');
    expect(problems).toEqual(['oreba3_t2: a glow decal set lacks a texture, so it is not drawn']);
  });
});
