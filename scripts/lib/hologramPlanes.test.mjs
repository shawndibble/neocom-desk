import { describe, expect, it } from 'vitest';
import { parseHull, readPlaneSets } from '../hologram-skins/blackLights.mjs';
import {
  parseFactionPlanes,
  pickPlanes,
  planeEntries,
  planeFileName,
  planeTints,
  planeTextures,
} from './hologramPlanes.mjs';

function table(strings, encoding) {
  const body = Buffer.from(strings.join('\0') + '\0', encoding);
  const out = Buffer.alloc(6 + body.length);
  out.writeUInt32LE(2 + body.length, 0);
  body.copy(out, 6);
  return out;
}

function blackObject(strings, className, members) {
  const id = (name) => {
    const bytes = Buffer.alloc(2);
    bytes.writeUInt16LE(strings.indexOf(name));
    return bytes;
  };
  const uint = (value) => {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32LE(value);
    return bytes;
  };
  const floats = (values) => {
    const bytes = Buffer.alloc(values.length * 4);
    values.forEach((value, i) => bytes.writeFloatLE(value, i * 4));
    return bytes;
  };
  const body = Buffer.concat([
    id(className),
    ...members.flatMap(([name, kind, value]) => [
      id(name),
      kind === 'string'
        ? id(value)
        : kind === 'uint'
          ? uint(value)
          : kind === 'bool'
            ? Buffer.from([value ? 1 : 0])
            : kind === 'list'
              ? Buffer.concat([uint(value.length), ...value])
              : floats(value),
    ]),
  ]);
  return Buffer.concat([uint(1), uint(body.length), body]);
}

const file = (strings, ...objects) =>
  Buffer.concat([Buffer.alloc(8), table(strings, 'latin1'), table([], 'utf16le'), ...objects]);

const FIELD = {
  name: 'forcefields',
  layer1MapResPath: 'res:/texture/sprite/caustics.dds',
  layer2MapResPath: 'res:/texture/sprite/caustics.dds',
  maskMapResPath: 'res:/texture/sprite/softwhite.dds',
};

const ITEM = {
  position: [10, 20, 30],
  rotation: [0, 0, 0, 1],
  scaling: [4, 8, 1],
  colorType: 31,
  intensity: [2],
  layer1Transform: [1, 2, 0, 0],
  layer2Transform: [3, 4, 0.5, 0.25],
  layer1Scroll: [0.04, 0, 0, 0],
  layer2Scroll: [0, -0.2, 0.1, 0.01],
};

describe('readPlaneSets', () => {
  const strings = [
    'EveSOFDataHull',
    'EveSOFDataHullPlaneSet',
    'EveSOFDataHullPlaneSetItem',
    'EveSOFDataPointLightAttachment',
    'planeSets',
    'items',
    'lights',
    'name',
    'forcefields',
    'layer1MapResPath',
    'res:/a.dds',
    'usage',
    'position',
    'layer1Scroll',
    'groupIndex',
    'skinned',
    'radius',
  ];

  it('reads a set with its textures and usage, and an item past the lights it carries', () => {
    const light = blackObject(strings, 'EveSOFDataPointLightAttachment', [
      ['radius', 'floats', [5]],
    ]);
    const item = blackObject(strings, 'EveSOFDataHullPlaneSetItem', [
      ['position', 'floats', [1, 2, 3]],
      ['lights', 'list', [light]],
      ['layer1Scroll', 'floats', [0.5, 0, 0, 0]],
      ['groupIndex', 'uint', 8],
    ]);
    const set = blackObject(strings, 'EveSOFDataHullPlaneSet', [
      ['name', 'string', 'forcefields'],
      ['layer1MapResPath', 'string', 'res:/a.dds'],
      ['usage', 'uint', 5],
      ['skinned', 'bool', true],
      ['items', 'list', [item]],
    ]);
    const hull = blackObject(strings, 'EveSOFDataHull', [['planeSets', 'list', [set]]]);
    const [read] = readPlaneSets(parseHull(file(strings, hull)));
    expect(read).toMatchObject({
      name: 'forcefields',
      layer1MapResPath: 'res:/a.dds',
      usage: 5,
      skinned: true,
    });
    expect(read.items).toHaveLength(1);
    expect(read.items[0]).toMatchObject({
      position: [1, 2, 3],
      layer1Scroll: [0.5, 0, 0, 0],
      groupIndex: 8,
    });
  });

  it('gives nothing for a hull without plane sets', () => {
    const hull = blackObject(strings, 'EveSOFDataHull', []);
    expect(readPlaneSets(parseHull(file(strings, hull)))).toEqual([]);
  });
});

describe('pickPlanes', () => {
  it('puts a plane in hull units and keeps its texture transforms and scroll', () => {
    const picked = pickPlanes([{ ...FIELD, items: [ITEM] }], [10, 0, 10], 20, true);
    expect(picked.sets).toHaveLength(1);
    expect(picked.sets[0].maps).toEqual([
      'res:/texture/sprite/caustics.dds',
      'res:/texture/sprite/caustics.dds',
      'res:/texture/sprite/softwhite.dds',
    ]);
    expect(picked.sets[0].haze).toBe(0);
    expect(picked.sets[0].atlas).toBe(1);
    expect(picked.sets[0].items).toEqual([
      [
        0, 1, 1, 0, 0, 0, 1, 0.2, 0.4, 1, 2, 0, 0, 3, 4, 0.5, 0.25, 0.04, 0, 0, 0, 0, -0.2, 0.1,
        0.01, 0, 0,
      ],
    ]);
  });

  it("uses CCP's defaults for the members an item leaves out", () => {
    const picked = pickPlanes(
      [{ ...FIELD, items: [{ position: [0, 0, 0], scaling: [2, 2, 2] }] }],
      [0, 0, 0],
      2,
      true
    );
    expect(picked.sets[0].items[0]).toEqual([
      0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    ]);
    expect(picked.tints).toEqual([{ type: 0, intensity: 1, saturation: 1 }]);
  });

  it('marks a haze set, and carries the mask atlas size and each item cell', () => {
    const picked = pickPlanes(
      [{ ...FIELD, usage: 5, atlasSize: 4, items: [{ ...ITEM, maskMapAtlasIndex: 6 }] }],
      [0, 0, 0],
      1,
      true
    );
    expect(picked.sets[0].haze).toBe(1);
    expect(picked.sets[0].atlas).toBe(4);
    expect(picked.sets[0].items[0][25]).toBe(6);
  });

  it('leaves out skin-only, video and bone-bound sets', () => {
    const sets = [
      { ...FIELD, visibilityGroup: 'infested', items: [ITEM] },
      { ...FIELD, usage: 2, items: [ITEM] },
      { ...FIELD, usage: 3, items: [ITEM] },
      { ...FIELD, skinned: true, items: [ITEM] },
      { ...FIELD, layer2MapResPath: '', items: [ITEM] },
    ];
    expect(pickPlanes(sets, [0, 0, 0], 1, true)).toEqual({
      sets: [],
      tints: [],
      unreadable: 0,
      unmapped: 1,
    });
  });

  it('leaves out a plane without an area, and a set left empty by it', () => {
    const flat = { ...ITEM, scaling: [0, 8, 1] };
    expect(pickPlanes([{ ...FIELD, items: [flat] }], [0, 0, 0], 1, true).sets).toEqual([]);
  });

  it('skips a half-read set or item and counts them', () => {
    const sets = [
      { ...FIELD, unreadable: true, items: [ITEM] },
      { ...FIELD, items: [ITEM, { ...ITEM, unreadable: true }] },
    ];
    const picked = pickPlanes(sets, [0, 0, 0], 1, true);
    expect(picked.unreadable).toBe(2);
    expect(picked.sets).toHaveLength(1);
    expect(picked.sets[0].items).toHaveLength(1);
  });

  it('shares one tint between planes coloured alike and numbers the others', () => {
    const picked = pickPlanes(
      [
        { ...FIELD, items: [ITEM, { ...ITEM, position: [1, 1, 1] }] },
        { ...FIELD, usage: 5, items: [{ ...ITEM, colorType: 32, saturation: [0.5] }] },
      ],
      [0, 0, 0],
      1,
      true
    );
    expect(picked.tints).toEqual([
      { type: 31, intensity: 2, saturation: 1 },
      { type: 32, intensity: 2, saturation: 0.5 },
    ]);
    expect(picked.sets.map((set) => set.items.map((item) => item[26]))).toEqual([[0, 0], [1]]);
  });

  it("colours an older hull's plane by its own colour and group", () => {
    const picked = pickPlanes(
      [{ ...FIELD, items: [{ ...ITEM, color: [1, 0.5, 0.25, 1], groupIndex: 30 }] }],
      [0, 0, 0],
      1,
      false
    );
    expect(picked.tints).toEqual([{ group: 30, color: [1, 0.5, 0.25] }]);
  });

  it('stops at 256 planes a hull', () => {
    const items = Array.from({ length: 200 }, () => ITEM);
    const picked = pickPlanes(
      [
        { ...FIELD, items },
        { ...FIELD, items },
        { ...FIELD, items },
      ],
      [0, 0, 0],
      1,
      true
    );
    expect(picked.sets.map((set) => set.items.length)).toEqual([200, 56]);
  });
});

describe('planeTints', () => {
  const colors = { PrimaryForcefield: [0.25, 0.4, 0.35], PrimaryBanner: [2, 2, 2] };

  it('multiplies the faction colour of the type by the intensity', () => {
    expect(planeTints([{ type: 31, intensity: 2, saturation: 1 }], colors, {})).toEqual([
      [0.5, 0.8, 0.7],
    ]);
  });

  it('pulls a colour towards its grey by the saturation', () => {
    const [grey] = planeTints([{ type: 31, intensity: 1, saturation: 0 }], colors, {});
    expect(grey[0]).toBe(grey[1]);
    expect(grey[1]).toBe(grey[2]);
    expect(grey[0]).toBeCloseTo(0.25 * 0.2126 + 0.4 * 0.7152 + 0.35 * 0.0722, 3);
  });

  it("is black for a colour the faction leaves out, and CCP's default for a billboard", () => {
    expect(
      planeTints(
        [
          { type: 32, intensity: 1, saturation: 1 },
          { type: 39, intensity: 1, saturation: 1 },
        ],
        colors,
        {}
      )
    ).toEqual([
      [0, 0, 0],
      [2.5, 2.5, 2.5],
    ]);
  });

  it("takes an older hull's colour from the faction plane set of its group, else its own", () => {
    expect(
      planeTints(
        [
          { group: 30, color: [1, 1, 1] },
          { group: 99, color: [1, 0.5, 0.25] },
          { group: -1, color: [0.1, 0.2, 0.3] },
        ],
        colors,
        { 30: [0, 1.051, 1.953] }
      )
    ).toEqual([
      [0, 1.051, 1.953],
      [1, 0.5, 0.25],
      [0.1, 0.2, 0.3],
    ]);
  });
});

describe('planeEntries', () => {
  const set = (maps) => ({ maps, haze: 0, atlas: 1, items: [[0]] });
  const files = new Map([['res:/a.dds', 'a.1']]);
  const sof6 = { sets: [set(['res:/a.dds'])], tints: [{ type: 31, intensity: 2, saturation: 1 }] };
  const older = { sets: [set(['res:/a.dds'])], tints: [{ group: 1, color: [1, 0, 0] }] };

  it('names the hashed files and resolves each faction of a hull', () => {
    const entries = planeEntries(
      { h: sof6 },
      files,
      [
        ['h', 'f'],
        ['other', 'f'],
      ],
      { f: { PrimaryForcefield: [0.1, 0.2, 0.3] } },
      {}
    );
    expect(entries.planes.h[0].maps).toEqual(['a.1']);
    expect(entries.tints).toEqual({ h__f: [[0.2, 0.4, 0.6]] });
    expect(entries.problems).toEqual([]);
  });

  it('drops a set whose texture was not converted and says so', () => {
    const picks = { h: { sets: [set(['res:/a.dds']), set(['res:/b.dds'])], tints: [] } };
    const entries = planeEntries(picks, files, [], {}, {});
    expect(entries.planes.h).toHaveLength(1);
    expect(entries.problems).toEqual(['h: a plane set lacks a texture, so it is not drawn']);
  });

  it("keeps an older hull's planes when the faction has no colours", () => {
    const entries = planeEntries({ h: older }, files, [['h', 'f']], {}, { f: { 1: [0, 1, 0] } });
    expect(entries.tints).toEqual({ h__f: [[0, 1, 0]] });
    expect(entries.problems).toEqual([]);
  });

  it('draws an sof6 hull black and reports it when the faction has no colours', () => {
    const entries = planeEntries({ h: sof6 }, files, [['h', 'f']], {}, {});
    expect(entries.tints).toEqual({ h__f: [[0, 0, 0]] });
    expect(entries.problems).toEqual(['h__f: the faction has no colours, so its planes are black']);
  });
});

describe('parseFactionPlanes', () => {
  const strings = [
    'EveSOFDataFactionPlaneSet',
    'groupIndex',
    'name',
    'color',
    'holos_primary',
    'Gala_01',
  ];

  it('reads the colour of each group, black for a set without one', () => {
    const bytes = file(
      strings,
      Buffer.alloc(6),
      blackObject(strings, 'EveSOFDataFactionPlaneSet', [
        ['groupIndex', 'uint', 30],
        ['name', 'string', 'holos_primary'],
        ['color', 'floats', [0, 1.0509804, 1.9529412, 0.79]],
      ]),
      blackObject(strings, 'EveSOFDataFactionPlaneSet', [
        ['groupIndex', 'uint', 987],
        ['name', 'string', 'Gala_01'],
      ])
    );
    expect(parseFactionPlanes(bytes)).toEqual({ 30: [0, 1.051, 1.953], 987: [0, 0, 0] });
  });

  it('is empty for a faction without plane sets', () => {
    expect(parseFactionPlanes(file(['x'], Buffer.alloc(12)))).toEqual({});
  });
});

describe('planeTextures', () => {
  it('lists each texture a hull needs once, under a name that tells two paths apart', () => {
    const picked = pickPlanes(
      [
        { ...FIELD, items: [ITEM] },
        { ...FIELD, maskMapResPath: 'res:/other/softwhite.dds', items: [ITEM] },
      ],
      [0, 0, 0],
      1,
      true
    );
    const paths = planeTextures([picked, null]);
    expect(paths).toEqual([
      'res:/texture/sprite/caustics.dds',
      'res:/texture/sprite/softwhite.dds',
      'res:/other/softwhite.dds',
    ]);
    expect(planeFileName(paths[1])).toMatch(/^softwhite-[0-9a-f]{6}$/);
    expect(planeFileName(paths[1])).not.toBe(planeFileName(paths[2]));
    expect(planeFileName('res:/Texture/Sprite/SoftWhite.dds')).toBe(planeFileName(paths[1]));
  });
});
