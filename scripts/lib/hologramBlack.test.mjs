import { describe, expect, it } from 'vitest';
import {
  parseHull,
  readControllers,
  readSpotlightSets,
  readSpriteSets,
} from '../hologram-skins/blackLights.mjs';

const LISTS = new Set(['controllers', 'spriteSets', 'spotlightSets', 'planeSets', 'items']);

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
