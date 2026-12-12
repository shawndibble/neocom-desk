import { describe, expect, it } from 'vitest';
import {
  parseHull,
  readChildSets,
  readLocatorSets,
  readDecalSets,
  readHazeSets,
  readPlaneSets,
  readControllers,
  readSpotlightSets,
  readSpriteSets,
} from '../hologram-skins/blackLights.mjs';

const LISTS = new Set([
  'controllers',
  'spriteSets',
  'spotlightSets',
  'planeSets',
  'hazeSets',
  'items',
  'lights',
  'decalSets',
  'parameters',
]);

function black(root) {
  const strings = [];
  const index = (value) => {
    if (!strings.includes(value)) strings.push(value);
    const bytes = Buffer.alloc(2);
    bytes.writeUInt16LE(strings.indexOf(value));
    return bytes;
  };
  const uint = (value) => {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32LE(value);
    return bytes;
  };
  const value = (name, content) => {
    if (LISTS.has(name)) return Buffer.concat([uint(content.length), ...content.map(object)]);
    if (Array.isArray(content)) return Buffer.from(new Float32Array(content).buffer);
    if (typeof content === 'string') return index(content);
    if (typeof content === 'boolean') return Buffer.from([content ? 1 : 0]);
    return uint(content);
  };
  const object = ([className, fields]) => {
    const body = Buffer.concat([
      index(className),
      ...Object.entries(fields).flatMap(([name, content]) => [index(name), value(name, content)]),
    ]);
    return Buffer.concat([uint(1), uint(body.length), body]);
  };
  const table = (names, encoding) => {
    const body = Buffer.from(names.join('\0') + '\0', encoding);
    return Buffer.concat([uint(2 + body.length), Buffer.alloc(2), body]);
  };
  const body = object(root);
  return Buffer.concat([Buffer.alloc(8), table(strings, 'latin1'), table([], 'utf16le'), body]);
}

const item = (className, fields = {}) => [className, fields];
const hull = parseHull(
  black([
    'EveSOFDataHull',
    {
      name: 'cb2_t1',
      controllers: [
        item('EveSOFDataHullController', { path: 'res:/a/shipstandard.red' }),
        item('EveSOFDataHullController', { path: 'res:/a/shiploop.red' }),
      ],
      spriteSets: [
        item('EveSOFDataHullSpriteSet', {
          name: 'primary',
          skinned: true,
          items: [item('EveSOFDataHullSpriteSetItem', { boneIndex: 1 })],
        }),
      ],
      spotlightSets: [
        item('EveSOFDataHullSpotlightSet', {
          name: 'lit',
          skinned: true,
          items: [
            item('EveSOFDataHullSpotlightSetItem', { boneIndex: 3 }),
            item('EveSOFDataHullSpotlightSetItem'),
          ],
        }),
        item('EveSOFDataHullSpotlightSet', {
          name: 'loose',
          items: [item('EveSOFDataHullSpotlightSetItem', { boneIndex: 5 })],
        }),
      ],
      planeSets: [
        item('EveSOFDataHullPlaneSet', {
          name: 'field',
          skinned: true,
          items: [item('EveSOFDataHullPlaneSetItem', { boneIndex: 2 })],
        }),
      ],
    },
  ])
);

describe('a hull file', () => {
  it('lists the controllers the hull names', () => {
    expect(readControllers(hull)).toEqual(['res:/a/shipstandard.red', 'res:/a/shiploop.red']);
    expect(readControllers(parseHull(black(['EveSOFDataHull', { name: 'bare' }])))).toEqual([]);
  });

  it('keeps whether a spotlight set is skinned, and the binding each item names', () => {
    expect(readSpotlightSets(hull)).toEqual([
      { name: 'lit', skinned: true, visibilityGroup: undefined, items: [{ boneIndex: 3 }, {}] },
      { name: 'loose', skinned: false, visibilityGroup: undefined, items: [{ boneIndex: 5 }] },
    ]);
  });

  it('keeps whether a sprite set is skinned, and its items', () => {
    expect(readSpriteSets(hull)).toEqual([
      { name: 'primary', skinned: true, items: [{ boneIndex: 1 }] },
    ]);
  });
});

describe('a glow decal', () => {
  it('is read whole: its glow colour, and each parameter as a name and four numbers', () => {
    const bytes = black([
      'EveSOFDataHull',
      {
        name: 'oreba3_t2',
        decalSets: [
          item('EveSOFDataHullDecalSet', {
            name: 'primary',
            items: [
              item('EveSOFDataHullDecalSetItem', {
                name: 'GlowRotation_FU',
                usage: 4,
                glowColorType: 14,
                boneIndex: 10,
                parameters: [
                  item('EveSOFDataParameter', {
                    name: 'DecalTextureScaling',
                    value: [0, 0.25, 0, 2.5],
                  }),
                  item('EveSOFDataParameter', { name: 'DecalTextureOffset' }),
                ],
                position: [0, -50.75, 57.5],
                rotation: [0, 0, 0, 1],
                scaling: [12.25, 14, 14],
              }),
            ],
          }),
        ],
      },
    ]);
    expect(readDecalSets(parseHull(bytes))).toEqual([
      {
        name: 'primary',
        visibilityGroup: undefined,
        items: [
          {
            name: 'GlowRotation_FU',
            usage: 4,
            glowColorType: 14,
            boneIndex: 10,
            parameters: [
              { name: 'DecalTextureScaling', value: [0, 0.25, 0, 2.5] },
              { name: 'DecalTextureOffset' },
            ],
            position: [0, -50.75, 57.5],
            rotation: [0, 0, 0, 1],
            scaling: [12.25, 14, 14],
          },
        ],
      },
    ]);
  });
});

describe('the members a glow decal brought', () => {
  it('keep the logo a decal names when its glow colour is written first', () => {
    const bytes = black([
      'EveSOFDataHull',
      {
        name: 'abc4_t1',
        decalSets: [
          item('EveSOFDataHullDecalSet', {
            name: 'primary',
            items: [
              item('EveSOFDataHullDecalSetItem', { usage: 6, glowColorType: 12, logoType: 2 }),
            ],
          }),
        ],
      },
    ]);
    expect(readDecalSets(parseHull(bytes))[0].items).toEqual([
      { usage: 6, glowColorType: 12, logoType: 2 },
    ]);
  });

  it('leave a plane item read as before', () => {
    const bytes = black([
      'EveSOFDataHull',
      {
        name: 'cb2_t1',
        planeSets: [
          item('EveSOFDataHullPlaneSet', {
            name: 'field',
            items: [
              item('EveSOFDataHullPlaneSetItem', {
                groupIndex: 3,
                color: [1, 0.5, 0.25, 1],
                position: [1, 2, 3],
                boneIndex: 2,
              }),
            ],
          }),
        ],
      },
    ]);
    expect(readPlaneSets(parseHull(bytes))[0].items).toEqual([
      { groupIndex: 3, color: [1, 0.5, 0.25, 1], position: [1, 2, 3], boneIndex: 2 },
    ]);
  });

  it('read four numbers as a value only on a parameter', () => {
    const bytes = black([
      'EveSOFDataHull',
      {
        name: 'cb2_t1',
        decalSets: [
          item('EveSOFDataHullDecalSet', {
            name: 'primary',
            items: [
              item('EveSOFDataHullDecalSetItem', {
                parameters: [item('EveSOFDataParameter', { name: 'a', value: [1, 2, 3, 4] })],
                usage: 5,
              }),
            ],
          }),
        ],
      },
    ]);
    expect(readDecalSets(parseHull(bytes))[0].items).toEqual([
      { parameters: [{ name: 'a', value: [1, 2, 3, 4] }], usage: 5 },
    ]);
  });
});

describe('readHazeSets', () => {
  it('reads the lights each haze item carries, past the sets it does not look at', () => {
    const bytes = black([
      'EveSOFDataHull',
      {
        name: 'oreba3_t2',
        spriteSets: [item('EveSOFDataHullSpriteSet', { name: 'primary' })],
        hazeSets: [
          item('EveSOFDataHullHazeSet', {
            name: 'glow',
            visibilityGroup: 'primary',
            items: [
              item('EveSOFDataHullHazeSetItem', {
                colorType: 12,
                boosterGainInfluence: true,
                lights: [
                  item('EveSOFDataPointLightAttachment', { noiseOctaves: 2 }),
                  item('EveSOFDataPointLightAttachment'),
                ],
              }),
            ],
          }),
        ],
      },
    ]);
    expect(readHazeSets(bytes)).toEqual([
      {
        name: 'glow',
        visibilityGroup: 'primary',
        items: [{ colorType: 12, boosterGainInfluence: true, lights: [{ noiseOctaves: 2 }, {}] }],
      },
    ]);
    expect(readHazeSets(black(['EveSOFDataHull', { name: 'bare' }]))).toEqual([]);
  });
});

describe('readLocatorSets', () => {
  it('lists the locator sets of a hull, those inside a group too, past empty entries', () => {
    const spot = { position: [1, 2, 3] };
    const sets = readLocatorSets({
      locatorSets: [
        { name: 'damage', locators: [spot, null] },
        null,
        {
          name: 'lights',
          locatorSets: [{ name: 'spots', locators: [spot, spot] }, { unreadable: true }],
        },
      ],
    });
    expect(sets).toEqual([
      { name: 'damage', unreadable: false, locators: [spot] },
      { name: 'spots', unreadable: false, locators: [spot, spot] },
      { name: '', unreadable: true, locators: [] },
    ]);
    expect(readLocatorSets(undefined)).toEqual([]);
  });
});

describe('readChildSets', () => {
  it('keeps the items a ship on its own is built with, in the primary group unless named, past empty entries', () => {
    const sets = readChildSets({
      childSets: [
        { items: [{ redFilePath: 'a.red' }, { redFilePath: 'b.red', buildFilter: 6 }] },
        { visibilityGroup: 'fx', items: [{ redFilePath: 'c.red', buildFilter: 0xffffffff }] },
        { items: [{ unreadable: true }] },
        undefined,
        { items: [undefined, { redFilePath: 'd.red' }] },
      ],
    });
    expect(sets).toEqual([
      { unreadable: false, visibilityGroup: 'primary', items: [{ redFilePath: 'a.red' }] },
      {
        unreadable: false,
        visibilityGroup: 'fx',
        items: [{ redFilePath: 'c.red', buildFilter: 0xffffffff }],
      },
      { unreadable: true, visibilityGroup: 'primary', items: [{ unreadable: true }] },
      { unreadable: false, visibilityGroup: 'primary', items: [{ redFilePath: 'd.red' }] },
    ]);
    expect(readChildSets(undefined)).toEqual([]);
  });
});
