import { describe, expect, it } from 'vitest';
import { parseHull, readDecalSets } from '../hologram-skins/blackLights.mjs';
import { MAX_ENGINES } from '../../src/features/fittings/ring/hologram/engines.ts';
import {
  parseFactionColors,
  factionSet,
  insertedPath,
  parseResPathInsert,
  spotlightColors,
  parseFactionAreas,
  triangleAreas,
  hullTriangles,
  areaTypesOf,
  areaRuns,
  parseMaterial,
  UNKNOWN_SURFACE,
  findEngines,
  boosterEngines,
  pickLights,
  lightBones,
  coneBones,
  runLengths,
  pickDecals,
  pickCones,
  parseFactionLogos,
  partSets,
  skinSetName,
  textureSetOf,
} from './hologramSkins.mjs';

function table(strings, encoding) {
  const body = Buffer.from(strings.join('\0') + '\0', encoding);
  const out = Buffer.alloc(6 + body.length);
  out.writeUInt32LE(2 + body.length, 0);
  body.copy(out, 6);
  return out;
}

function colorSetFile(colors) {
  const names = ['EveSOFDataFactionColorSet', ...colors.map(([name]) => name)];
  const members = Buffer.alloc(colors.length * 18);
  colors.forEach(([, rgb], i) => {
    members.writeUInt16LE(i + 1, i * 18);
    rgb.forEach((value, c) => members.writeFloatLE(value, i * 18 + 2 + c * 4));
  });
  const object = Buffer.alloc(10 + members.length);
  object.writeUInt32LE(1, 0);
  object.writeUInt32LE(2 + members.length, 4);
  object.writeUInt16LE(0, 8);
  members.copy(object, 10);
  return Buffer.concat([Buffer.alloc(8), table(names, 'latin1'), table([], 'utf16le'), object]);
}

describe('parseFactionColors', () => {
  it('reads every colour of a colour set by name, brighter than white included', () => {
    const file = colorSetFile([
      ['Primary', [0.696, 0.345, 0.172, 1]],
      ['Hull', [1.573, 4.657, 4.842, 1]],
    ]);
    expect(parseFactionColors(file)).toEqual({
      Primary: [0.696, 0.345, 0.172],
      Hull: [1.573, 4.657, 4.842],
    });
  });

  it('is null for a file without a colour set', () => {
    const file = Buffer.concat([Buffer.alloc(8), table(['x'], 'latin1'), table([], 'utf16le')]);
    expect(parseFactionColors(file)).toBeNull();
  });
});

describe('spotlightColors', () => {
  it('lists the three spotlight colours when the set has them all', () => {
    const colors = {
      PrimarySpotlight: [1, 0.5, 0.25],
      SecondarySpotlight: [0.5, 0.5, 1],
      TertiarySpotlight: [0.25, 1, 0.5],
    };
    expect(spotlightColors(colors)).toEqual([
      [1, 0.5, 0.25],
      [0.5, 0.5, 1],
      [0.25, 1, 0.5],
    ]);
    expect(spotlightColors({ PrimarySpotlight: [1, 0, 0] })).toBeNull();
  });
});

describe('textureSetOf', () => {
  it('names a set after its albedo and keeps the other maps', () => {
    const set = textureSetOf([
      { name: 'AlbedoMap', resFilePath: 'res:/dx9/model/ship/minmatar/frigate/mf4/mf4_t1_a.dds' },
      { name: 'MaterialMap', resFilePath: 'res:/m.dds' },
      { name: 'DirtMap', resFilePath: 'res:/d.dds' },
    ]);
    expect(set).toMatchObject({
      material: 'res:/m.dds',
      roughness: null,
      glow: null,
      paint: null,
      dirt: 'res:/d.dds',
    });
    expect(set?.name).toMatch(/^mf4_t1-[0-9a-f]{6}$/);
    expect(textureSetOf([{ name: 'NormalMap', resFilePath: 'x' }])).toBeNull();
  });

  it('tells two albedos with the same file name apart', () => {
    expect(skinSetName('res:/a/x_a.dds')).not.toBe(skinSetName('res:/b/x_a.dds'));
  });
});

describe('factionSet', () => {
  const set = {
    name: 'cf3_t2-0b2075',
    albedo: 'res:/dx9/model/ship/caldari/frigate/cf3/cf3_t2_a.dds',
    material: 'res:/dx9/model/ship/caldari/frigate/cf3/cf3_t2_m.dds',
    roughness: null,
  };
  const own = 'res:/dx9/model/ship/caldari/frigate/cf3/ishukone/cf3_t2_ishukone_m.dds';

  it('puts the faction in a folder and before the map letter of a path', () => {
    expect(insertedPath(set.material, 'ishukone')).toBe(own);
    expect(insertedPath('plain.dds', 'ishukone')).toBeNull();
  });

  it('swaps in the maps the faction has its own copy of, under a name of its own', () => {
    const worn = factionSet(set, 'ishukone', (path) => path === own);
    expect(worn).toEqual({ ...set, name: 'cf3_t2-0b2075-ishukone', material: own });
  });

  it('is the same set for a faction without an insert, or without files of its own', () => {
    expect(factionSet(set, null, () => true)).toBe(set);
    expect(factionSet(set, 'ishukone', () => false)).toBe(set);
  });
});

describe('parseResPathInsert', () => {
  function factionFile(members) {
    const names = ['EveSOFDataFaction'];
    const id = (text) => (names.includes(text) ? names.indexOf(text) : names.push(text) - 1);
    const body = Buffer.alloc(members.length * 4);
    members.forEach(([name, value], i) => {
      body.writeUInt16LE(id(name), i * 4);
      body.writeUInt16LE(id(value), i * 4 + 2);
    });
    const head = Buffer.alloc(10);
    head.writeUInt32LE(1, 0);
    head.writeUInt32LE(2 + body.length, 4);
    return Buffer.concat([
      Buffer.alloc(8),
      table(names, 'latin1'),
      table([], 'utf16le'),
      head,
      body,
    ]);
  }

  it('reads the insert a faction names after its name and description', () => {
    const file = factionFile([
      ['name', 'ishukone'],
      ['description', 'caldari'],
      ['resPathInsert', 'ishukone'],
      ['areaTypes', 'x'],
    ]);
    expect(parseResPathInsert(file)).toBe('ishukone');
  });

  it('is null for a faction without one', () => {
    const file = factionFile([
      ['name', 'soebase'],
      ['description', 'soe'],
      ['areaTypes', 'x'],
    ]);
    expect(parseResPathInsert(file)).toBeNull();
  });
});

describe('partSets', () => {
  const area = (normalMap, albedo) => ({
    normalMap,
    textures: [{ name: 'AlbedoMap', resFilePath: albedo }],
  });

  it('gives each part the set of the area with its normal map', () => {
    const { sets, ambiguous } = partSets(
      ['n1', 'n2'],
      [area('n2', 'res:/b_a.dds'), area('n1', 'res:/a_a.dds')]
    );
    expect(sets.map((set) => set?.albedo)).toEqual(['res:/a_a.dds', 'res:/b_a.dds']);
    expect(ambiguous).toBe(false);
  });

  it('flags a normal map shared by areas with different albedos', () => {
    expect(
      partSets(['n1'], [area('n1', 'res:/a_a.dds'), area('n1', 'res:/b_a.dds')]).ambiguous
    ).toBe(true);
  });
});

describe('parseMaterial', () => {
  function materialFile(parameters) {
    const names = ['EveSOFDataMaterial', 'EveSOFDataParameter', 'name', 'value'];
    const objects = Object.entries(parameters).map(([name, values], i) => {
      names.push(name);
      const object = Buffer.alloc(values ? 32 : 14);
      object.writeUInt32LE(i + 2, 0);
      object.writeUInt32LE(values ? 24 : 6, 4);
      object.writeUInt16LE(1, 8);
      object.writeUInt16LE(2, 10);
      object.writeUInt16LE(names.length - 1, 12);
      if (!values) return object;
      object.writeUInt16LE(3, 14);
      [...values, 1].slice(0, 4).forEach((value, c) => object.writeFloatLE(value, 16 + c * 4));
      return object;
    });
    return Buffer.concat([
      Buffer.alloc(8),
      table(names, 'latin1'),
      table([], 'utf16le'),
      ...objects,
    ]);
  }

  it('reads the diffuse, fresnel and dust colours and the gloss as the file gives them', () => {
    const parsed = parseMaterial(
      materialFile({
        DiffuseColor: [0, 0, 0],
        DustDiffuseColor: [0.025, 0.022, 0.018],
        FresnelColor: [0.578, 0.434, 0.258],
        Gloss: [0.5915, 0, 0],
      })
    );
    expect(parsed).toEqual({
      diffuse: [0, 0, 0],
      fresnel: [0.578, 0.434, 0.258],
      dust: [0.025, 0.022, 0.018],
      gloss: 0.5915,
    });
  });

  it('reads a colour the file leaves out as black, and one brighter than white as it is', () => {
    const parsed = parseMaterial(
      materialFile({ DiffuseColor: [1.73, 8.35, 10], FresnelColor: null, Gloss: null })
    );
    expect(parsed).toMatchObject({ diffuse: [1.73, 8.35, 10], fresnel: [0, 0, 0], gloss: 0 });
  });

  it('gives a material without a dust colour the usual dust', () => {
    const parsed = parseMaterial(
      materialFile({
        DiffuseColor: [0.1, 0.1, 0.1],
        FresnelColor: [0.04, 0.04, 0.04],
        Gloss: [0.5],
      })
    );
    expect(parsed.dust).toEqual(UNKNOWN_SURFACE.dust);
  });

  it('gives nothing for a file without the three it needs', () => {
    expect(parseMaterial(materialFile({ DiffuseColor: [0.1, 0.1, 0.1] }))).toBeNull();
    expect(parseMaterial(Buffer.alloc(40))).toBeNull();
  });
});

describe('parseFactionAreas', () => {
  function areaFile(areas) {
    const names = ['EveSOFDataAreaMaterial', 'colorType', 'material1', 'material2', 'material3'];
    names.push('material4');
    const id = (name) => {
      if (!names.includes(name)) names.push(name);
      return names.indexOf(name);
    };
    const parts = areas.map(({ area, materials, colorType }, i) => {
      const members = Buffer.alloc(materials.length * 4 + (colorType === undefined ? 0 : 6));
      materials.forEach((material, slot) => {
        members.writeUInt16LE(id(`material${slot + 1}`), slot * 4);
        members.writeUInt16LE(id(material), slot * 4 + 2);
      });
      if (colorType !== undefined) {
        members.writeUInt16LE(1, materials.length * 4);
        members.writeUInt32LE(colorType, materials.length * 4 + 2);
      }
      const object = Buffer.alloc(12 + members.length);
      object.writeUInt16LE(id(area), 0);
      object.writeUInt32LE(i + 1, 2);
      object.writeUInt32LE(2 + members.length, 6);
      object.writeUInt16LE(0, 10);
      members.copy(object, 12);
      return object;
    });
    return Buffer.concat([Buffer.alloc(8), table(names, 'latin1'), table([], 'utf16le'), ...parts]);
  }
  const four = ['black_satin_matt', 'copper_brushed', 'brass_brushed', 'grey_steel_brushed'];

  it('reads the four materials of the Primary area, and glows in the Hull colour by default', () => {
    expect(parseFactionAreas(areaFile([{ area: 'Primary', materials: four }]))).toEqual({
      0: { materials: four, glow: 'Hull' },
    });
  });

  it('reads every area by its type number, filling the slots a lesser area leaves out with its first', () => {
    const glass = ['glass_a', 'glass_a', 'glass_a', 'glass_a'];
    const file = areaFile([
      { area: 'Glass', materials: ['glass_a'], colorType: 13 },
      { area: 'Primary', materials: four, colorType: 1 },
    ]);
    expect(parseFactionAreas(file)).toEqual({
      0: { materials: four, glow: 'Secondary' },
      1: { materials: glass, glow: 'Glass' },
    });
  });

  it('leaves out a Primary area that lacks a material', () => {
    expect(parseFactionAreas(areaFile([{ area: 'Primary', materials: four.slice(0, 3) }]))).toEqual(
      {}
    );
  });
});

describe('triangleAreas', () => {
  const at = (x) => [
    [x, 0, 0],
    [x + 1, 0, 0],
    [x, 1, 0],
  ];

  it('gives a triangle the type of the marked one it sits on, within rounding', () => {
    const marked = [{ corners: at(10), type: 1 }];
    expect(triangleAreas(marked, [at(0), at(10.05), at(20)], 0.1)).toEqual([0, 1, 0]);
  });

  it('takes the nearest marked triangle when two are in reach', () => {
    const marked = [
      { corners: at(10.15), type: 2 },
      { corners: at(10.02), type: 3 },
    ];
    expect(triangleAreas(marked, [at(10)], 0.1)).toEqual([3]);
  });
});

describe('triangleAreas across a cell edge', () => {
  const at = (x) => [
    [x, 0, 0],
    [x, 0.003, 0],
    [x, 0, 0.003],
  ];

  it('finds a marked triangle in the next cell, on the far side of zero', () => {
    expect(triangleAreas([{ corners: at(-0.02), type: 1 }], [at(0.02)], 0.1)).toEqual([1]);
  });

  it('keeps the first marked of two on the same spot, and the hull where it is nearer', () => {
    const marked = [
      { corners: at(1), type: 0 },
      { corners: at(1), type: 1 },
      { corners: at(1.1), type: 1 },
    ];
    expect(triangleAreas(marked, [at(1.01), at(1.09)], 0.1)).toEqual([0, 1]);
  });
});

describe('hullTriangles and areaTypesOf', () => {
  it("reads each triangle's corners from eight numbers a vertex", () => {
    const vertexData = new Float32Array(24);
    vertexData.set([1, 2, 3], 0);
    vertexData.set([4, 5, 6], 8);
    vertexData.set([7, 8, 9], 16);
    expect(hullTriangles({ indices: new Uint32Array([2, 0, 1]), vertexData })).toEqual([
      [
        [7, 8, 9],
        [1, 2, 3],
        [4, 5, 6],
      ],
    ]);
  });

  it("lists the types a hull's runs use, apart from the hull itself", () => {
    expect(
      areaTypesOf([
        [0, 5, 1, 2],
        [2, 1, 0, 3, 1, 1],
      ])
    ).toEqual([1, 2]);
  });
});

describe('areaRuns', () => {
  it('lists each part as type and count pairs, in triangle order', () => {
    expect(areaRuns([0, 0, 1, 0, 2, 2], [4, 2])).toEqual([
      [0, 2, 1, 1, 0, 1],
      [2, 2],
    ]);
  });
});

describe('findEngines', () => {
  const disc = (x, y, z, radius) => ({
    points: [
      [x - radius, y, z],
      [x + radius, y, z],
      [x, y + radius, z],
      [x, y - radius, z],
    ],
    triangles: [[0, 1, 2]],
  });

  function merge(...discs) {
    const vertices = [];
    const triangles = [];
    for (const { points, triangles: tris } of discs) {
      const base = vertices.length;
      vertices.push(...points);
      for (const tri of tris) triangles.push(tri.map((i) => i + base));
    }
    return { vertices, triangles };
  }

  it('makes one engine of discs stacked along the exhaust axis, at its rear end', () => {
    const { vertices, triangles } = merge(disc(5, 1, -10, 2), disc(5, 1, -14, 3));
    const engines = findEngines(vertices, triangles);
    expect(engines).toHaveLength(1);
    expect(engines[0].position[2]).toBeCloseTo(-14);
    expect(engines[0].radius).toBeCloseTo(3);
  });

  it('keeps engines apart across the back of the ship and keeps the largest first', () => {
    const { vertices, triangles } = merge(disc(-20, 0, -10, 2), disc(20, 0, -10, 4));
    const engines = findEngines(vertices, triangles);
    expect(engines.map((engine) => engine.radius)).toEqual([4, 2]);
  });

  it('gives nothing for a hull without booster triangles', () => {
    expect(findEngines([], [])).toEqual([]);
  });
});

describe('boosterEngines', () => {
  const item = (x, y, z, width, height = width) => ({
    transform: [width, 0, 0, 0, 0, height, 0, 0, 0, 0, 30, 0, x, y, z, 1],
  });

  it('places a glow at each booster, sized by half its width, in the hull frame', () => {
    expect(boosterEngines([item(10, 20, -100, 4)], [0, 10, 0], 100)).toEqual([
      [0.1, 0.1, -1, 0.02],
    ]);
  });

  it('sizes a flat booster by its wide side', () => {
    expect(boosterEngines([item(0, 0, -50, 0.2, 6)], [0, 0, 0], 100)).toEqual([[0, 0, -0.5, 0.03]]);
  });

  it('makes one glow of boosters layered on the same nozzle', () => {
    const engines = boosterEngines([item(10, 0, -50, 10), item(10, 1, -48, 10)], [0, 0, 0], 100);
    expect(engines).toEqual([[0.1, 0, -0.5, 0.05]]);
  });

  it('keeps the largest the ring can draw, with each mirrored pair side by side', () => {
    const widths = Array.from({ length: MAX_ENGINES / 2 + 1 }, (_, i) => i + 1);
    const items = widths.flatMap((width) => [
      item(width * 10, 0, -50, width),
      item(-width * 10, 0, -50, width),
    ]);
    const engines = boosterEngines(items, [0, 0, 0], 100);
    expect(engines).toHaveLength(MAX_ENGINES);
    expect(engines.map(([x]) => x)).toEqual(
      widths
        .slice(1)
        .toReversed()
        .flatMap((width) => [width / 10, -width / 10])
    );
  });

  it('leaves out half a mirrored pair rather than draw one side only', () => {
    const pairs = Array.from({ length: MAX_ENGINES / 2 - 1 }, (_, i) => 30 + i * 10);
    const items = [
      item(0, 0, -50, 8),
      ...pairs.flatMap((x) => [item(x, 0, -50, 4), item(-x, 0, -50, 4)]),
      ...[400, 410].flatMap((x) => [item(x, 0, -50, 2), item(-x + 0.01, 0, -50, 2)]),
    ];
    const engines = boosterEngines(items, [0, 0, 0], 100);
    expect(engines.map(([x]) => x)).toEqual([
      0,
      ...pairs.toReversed().flatMap((x) => [x / 100, -x / 100]),
    ]);
  });

  it('gives nothing without readable boosters', () => {
    expect(boosterEngines(undefined, [0, 0, 0], 1)).toEqual([]);
    expect(boosterEngines([{}, { transform: [1, 2] }], [0, 0, 0], 1)).toEqual([]);
  });
});

describe('coneBones', () => {
  const cone = (extra = {}) => ({ transform: Array.from({ length: 16 }, () => 1), ...extra });

  it('names the bone of each drawn spotlight of a skinned set, 0 where it names none', () => {
    const drawn = { name: 'primary', skinned: true, items: [cone({ boneIndex: 3 }), {}, cone()] };
    expect(coneBones([drawn])).toEqual([3, 0]);
  });

  it('names nothing for a set that is not skinned, or that the ring does not draw', () => {
    const items = [cone({ boneIndex: 3 })];
    expect(coneBones([{ name: 'primary', items }])).toEqual([]);
    expect(coneBones([{ name: 'police', skinned: true, items }])).toEqual([]);
    expect(
      coneBones([
        { name: 'primary', skinned: true, visibilityGroup: 'event', items },
        { name: 'primary lit', items },
      ])
    ).toEqual([]);
  });
});

describe('runLengths', () => {
  it('lists each run as a value and a count', () => {
    expect(runLengths([0, 0, 0, 2, 2, 0, 1])).toEqual([0, 3, 2, 2, 0, 1, 1, 1]);
    expect(runLengths(Uint8Array.of(4, 4))).toEqual([4, 2]);
    expect(runLengths([])).toEqual([]);
  });
});

describe('pickLights', () => {
  const light = (x, scale, extra = {}) => ({
    position: [x, 0, 0],
    maxScale: [scale],
    blinkRate: [0.25],
    blinkPhase: [0.5],
    ...extra,
  });

  it('reads the primary set, in hull units, largest first', () => {
    const sets = [
      { name: 'police', items: [light(1, 9)] },
      { name: 'primary skinned', items: [light(10, 2), light(20, 6, { colorType: 1 })] },
    ];
    expect(pickLights(sets, [0, 0, 0], 10)).toEqual([
      [2, 0, 0, 0.6, 1, 0.25, 0.5],
      [1, 0, 0, 0.2, 0, 0.25, 0.5],
    ]);
  });

  it('drops tiny and duplicate lights', () => {
    const sets = [{ name: 'primary', items: [light(1, 0.1), light(5, 3), light(5, 3)] }];
    expect(pickLights(sets, [0, 0, 0], 1)).toHaveLength(1);
  });

  it('names the bone of each picked light of a skinned set, in the order they are picked', () => {
    const skinned = {
      name: 'primary',
      skinned: true,
      items: [light(1, 2, { boneIndex: 3 }), light(2, 0.1, { boneIndex: 4 }), light(5, 6)],
    };
    expect(lightBones([skinned])).toEqual([0, 3]);
    expect(lightBones([{ ...skinned, skinned: false }])).toEqual([null, null]);
    expect(lightBones([{ name: 'police', skinned: true, items: [light(1, 3)] }])).toEqual([]);
  });

  it('gives nothing without a primary set', () => {
    expect(pickLights([{ name: 'police', items: [light(1, 3)] }], [0, 0, 0], 1)).toEqual([]);
  });
});

describe('pickDecals', () => {
  const textures = [
    { name: 'DecalAlbedoMap', resFilePath: 'res:/a.dds' },
    { name: 'DecalNormalMap', resFilePath: 'res:/n.dds' },
    { name: 'DecalTransparencyMap', resFilePath: 'res:/t.dds' },
  ];
  const decal = (extra = {}) => ({
    name: 'mark',
    position: [10, 0, 0],
    rotation: [0, 0, 0, 1],
    scaling: [2, 4, 6],
    textures,
    ...extra,
  });

  it('maps the decal box, whose scaling is a half-extent, to texture coordinates in hull units', () => {
    const [picked] = pickDecals([{ name: 'primary', items: [decal()] }], [0, 0, 0], 10);
    expect(picked).toEqual({
      albedo: 'res:/a.dds',
      mask: 'res:/t.dds',
      rows: [2.5, 0, 0, -2, 0, 1.25, 0, 0.5, 0, 0, 0.83333, 0.5],
      axis: [1, 0, 0],
    });
  });

  it('follows the rotation: a quarter turn about z puts the depth along y', () => {
    const half = Math.SQRT1_2;
    const [picked] = pickDecals(
      [{ name: 'primary', items: [decal({ rotation: [0, 0, half, half] })] }],
      [0, 0, 0],
      10
    );
    expect(picked.axis.map((value) => Math.round(value * 1000) / 1000)).toEqual([0, 1, 0]);
  });

  it('sends a point on the rotated box to its texture coordinates', () => {
    const half = Math.SQRT1_2;
    const [picked] = pickDecals(
      [{ name: 'primary', items: [decal({ rotation: [0, 0, half, half], position: [0, 0, 0] })] }],
      [0, 0, 0],
      1
    );
    const at = [0, 1, 0, 1];
    const [x, y, z] = [0, 1, 2].map((row) =>
      picked.rows.slice(row * 4, row * 4 + 4).reduce((sum, value, i) => sum + value * at[i], 0)
    );
    expect([x, y, z].map((value) => Math.round(value * 1000) / 1000)).toEqual([0.75, 0.5, 0.5]);
  });

  it('keeps only the plain set, and only decals with a position, a size and a shape', () => {
    const sets = [
      {
        name: 'primary',
        items: [decal(), decal({ position: undefined }), decal({ textures: [] })],
      },
      { name: 'capsuleerday_24', visibilityGroup: 'capsuleerday_24', items: [decal()] },
    ];
    expect(pickDecals(sets, [0, 0, 0], 1)).toHaveLength(1);
  });

  it('takes a logo decal from the faction logo its logoType names', () => {
    const logos = { Secondary: { albedo: 'res:/s_a.dds', mask: 'res:/s_t.dds' } };
    const item = {
      name: 'secondary_logo_front',
      usage: 6,
      logoType: 1,
      position: [0, 0, 0],
      rotation: [0, 0, 0, 1],
      scaling: [1, 1, 1],
    };
    const picked = pickDecals(
      [{ name: 'primary', items: [item, { ...item, logoType: 2 }] }],
      [0, 0, 0],
      1,
      logos
    );
    expect(picked.map(({ albedo, mask }) => [albedo, mask])).toEqual([
      ['res:/s_a.dds', 'res:/s_t.dds'],
    ]);
  });

  it('gives a logo the fresnel map of its faction and a marking its own', () => {
    const marking = decal({
      textures: [...textures, { name: 'DecalFresnelMap', resFilePath: 'res:/f.dds' }],
    });
    const logos = {
      Primary: { albedo: 'res:/p_a.dds', mask: 'res:/p_t.dds', fresnel: 'res:/p_f.dds' },
    };
    const base = { position: [0, 0, 0], rotation: [0, 0, 0, 1], scaling: [1, 1, 1] };
    const items = [marking, { name: 'primary_logo_right', usage: 6, ...base }];
    const picked = pickDecals([{ name: 'primary', items }], [0, 0, 0], 1, logos);
    expect(picked.map(({ fresnel }) => fresnel)).toEqual(['res:/p_f.dds', 'res:/f.dds']);
  });

  it('puts the logos before the markings', () => {
    const logos = { Primary: { albedo: 'res:/p_a.dds', mask: 'res:/p_t.dds' } };
    const base = { position: [0, 0, 0], rotation: [0, 0, 0, 1], scaling: [1, 1, 1] };
    const items = [decal(), { name: 'primary_logo_right', usage: 6, ...base }];
    const picked = pickDecals([{ name: 'primary', items }], [0, 0, 0], 1, logos);
    expect(picked.map(({ albedo }) => albedo)).toEqual(['res:/p_a.dds', 'res:/a.dds']);
  });

  it('gives nothing for a hull without decals', () => {
    expect(pickDecals([], [0, 0, 0], 1)).toEqual([]);
  });
});

describe('readDecalSets', () => {
  const names = [
    'EveSOFDataHull',
    'decalSets',
    'EveSOFDataHullDecalSet',
    'name',
    'primary',
    'items',
    'EveSOFDataHullDecalSetItem',
    'mark',
    'indexBuffer',
    'rotation',
    'scaling',
  ];
  const id = (name) => names.indexOf(name);
  const u16 = (value) => {
    const out = Buffer.alloc(2);
    out.writeUInt16LE(value);
    return out;
  };
  const u32 = (value) => {
    const out = Buffer.alloc(4);
    out.writeUInt32LE(value);
    return out;
  };
  const floats = (values) =>
    Buffer.concat(
      values.map((value) => {
        const out = Buffer.alloc(4);
        out.writeFloatLE(value);
        return out;
      })
    );
  const object = (className, ...members) => {
    const body = Buffer.concat([u16(id(className)), ...members]);
    return Buffer.concat([u32(1), u32(body.length), body]);
  };
  const file = (skip) => {
    const item = object(
      'EveSOFDataHullDecalSetItem',
      u16(id('name')),
      u16(id('mark')),
      u16(id('indexBuffer')),
      u32(skip),
      Buffer.alloc(Math.min(skip, 8)),
      u16(id('rotation')),
      floats([0, 0, 0, 1]),
      u16(id('scaling')),
      floats([1, 2, 3])
    );
    const set = object(
      'EveSOFDataHullDecalSet',
      u16(id('name')),
      u16(id('primary')),
      u16(id('items')),
      u32(1),
      item
    );
    const hull = object('EveSOFDataHull', u16(id('decalSets')), u32(1), set);
    return Buffer.concat([Buffer.alloc(8), table(names, 'latin1'), table([''], 'utf16le'), hull]);
  };

  it('reads the members after an index buffer it skips', () => {
    const [set] = readDecalSets(parseHull(file(8)));
    expect(set.name).toBe('primary');
    expect(set.items[0]).toMatchObject({
      name: 'mark',
      rotation: [0, 0, 0, 1],
      scaling: [1, 2, 3],
    });
  });

  it('marks an item unreadable, without throwing, when a skip runs past the file', () => {
    const [set] = readDecalSets(parseHull(file(100000)));
    expect(set.items[0].rotation).toBeUndefined();
  });
});

describe('pickCones', () => {
  it('turns the spotlight colour type into an index into the faction spotlight colours', () => {
    const base = { transform: [6, 0, 0, 0, 0, 6, 0, 0, 0, 0, 20, 0, 0, 0, 0, 1] };
    const items = [37, 38, 36, undefined].map((colorType) => ({ ...base, colorType }));
    const picked = pickCones([{ name: 'primary', items }], [0, 0, 0], 100);
    expect(picked.map((cone) => cone[6])).toEqual([1, 2, 0, 0]);
  });

  const matrix = (scale, at) => [scale[0], 0, 0, 0, 0, scale[1], 0, 0, 0, 0, scale[2], 0, ...at, 1];
  const cone = (extra = {}) => ({
    transform: matrix([6, 6, 20], [10, 20, 100]),
    coneIntensity: [0.2],
    ...extra,
  });

  it('puts the cone in the ring frame with its length and width', () => {
    const picked = pickCones([{ name: 'primary', items: [cone()] }], [0, 0, 0], 100);
    expect(picked).toEqual([[0.1, 0.2, 1, 0.2, 0.06, 0.2, 0]]);
  });

  it('skips a skin-only set and an item without a transform', () => {
    const sets = [
      { name: 'primary', visibilityGroup: 'event', items: [cone()] },
      { name: 'primary', items: [{ coneIntensity: [1] }] },
    ];
    expect(pickCones(sets, [0, 0, 0], 100)).toEqual([]);
  });
});

describe('parseFactionLogos', () => {
  const strings = [
    'EveSOFDataFaction',
    'EveSOFDataLogoSet',
    'EveSOFDataLogo',
    'Primary',
    'Marking_01',
    'res:/decal/logo_a.dds',
    'res:/decal/logo_t.dds',
    'res:/decal/logo_f.dds',
    'res:/decal/stripe_a.dds',
    'res:/decal/stripe_t.dds',
  ];
  const u16 = (value) => {
    const out = Buffer.alloc(2);
    out.writeUInt16LE(value);
    return out;
  };
  const u32 = (value) => {
    const out = Buffer.alloc(4);
    out.writeUInt32LE(value);
    return out;
  };
  const logo = (name, paths) => {
    const body = Buffer.concat([u16(2), ...paths.map((path) => u16(strings.indexOf(path)))]);
    return Buffer.concat([u16(strings.indexOf(name)), u32(1), u32(body.length), body]);
  };
  const file = (logos) => {
    const body = Buffer.concat([u16(1), ...logos]);
    const set = Buffer.concat([u32(1), u32(body.length), body]);
    return Buffer.concat([Buffer.alloc(8), table(strings, 'latin1'), table([''], 'utf16le'), set]);
  };

  it('reads each named logo with its colour and mask textures', () => {
    const bytes = file([
      logo('Primary', ['res:/decal/logo_a.dds', 'res:/decal/logo_t.dds']),
      logo('Marking_01', ['res:/decal/stripe_a.dds', 'res:/decal/stripe_t.dds']),
    ]);
    expect(parseFactionLogos(bytes)).toEqual({
      Primary: { albedo: 'res:/decal/logo_a.dds', mask: 'res:/decal/logo_t.dds' },
      Marking_01: { albedo: 'res:/decal/stripe_a.dds', mask: 'res:/decal/stripe_t.dds' },
    });
  });

  it('reads the fresnel map a metallic logo takes its colour from', () => {
    const bytes = file([
      logo('Primary', ['res:/decal/logo_a.dds', 'res:/decal/logo_f.dds', 'res:/decal/logo_t.dds']),
    ]);
    expect(parseFactionLogos(bytes)).toEqual({
      Primary: {
        albedo: 'res:/decal/logo_a.dds',
        mask: 'res:/decal/logo_t.dds',
        fresnel: 'res:/decal/logo_f.dds',
      },
    });
  });

  it('is empty for a faction with no logos', () => {
    expect(parseFactionLogos(file([]))).toEqual({});
  });
});
