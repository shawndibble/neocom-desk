import { describe, expect, it } from 'vitest';
import { MAX_POINT_LIGHTS, packPointLights } from './pointLights';

const light = (x: number, level = 1) => [x, 0.1, 0.2, 0.5, level, level / 2, 0];

describe('packPointLights', () => {
  it('splits each light into where it reaches and what it sheds, padded to the loop', () => {
    const packed = packPointLights([...light(1), ...light(2, 4)]);
    expect(packed.count).toBe(2);
    expect(packed.spots).toHaveLength(MAX_POINT_LIGHTS * 4);
    expect(packed.hues).toHaveLength(MAX_POINT_LIGHTS * 3);
    expect([...packed.spots.slice(0, 8)].map((value) => Math.round(value * 10) / 10)).toEqual([
      1, 0.1, 0.2, 0.5, 2, 0.1, 0.2, 0.5,
    ]);
    expect([...packed.hues.slice(0, 6)]).toEqual([1, 0.5, 0, 4, 2, 0]);
    expect([...packed.spots.slice(8)].every((value) => value === 0)).toBe(true);
  });

  it('keeps the first lights the loop has room for', () => {
    const many = Array.from({ length: MAX_POINT_LIGHTS + 3 }, (_, i) => light(i)).flat();
    const packed = packPointLights(many);
    expect(packed.count).toBe(MAX_POINT_LIGHTS);
    expect(packed.spots[(MAX_POINT_LIGHTS - 1) * 4]).toBe(MAX_POINT_LIGHTS - 1);
  });

  it('lights nothing for a hull without the key or with an entry it cannot read', () => {
    for (const entry of [undefined, null, [], [1, 2, 3], 'lights', { 0: 1 }, [...light(1), 5]])
      expect(packPointLights(entry).count).toBe(0);
  });

  it('drops a light with no reach, no light, or a number that is not one', () => {
    const packed = packPointLights([
      ...light(1),
      ...[2, 0, 0, 0, 1, 1, 1],
      ...[3, 0, 0, 1, 0, 0, 0],
      ...[4, 0, 0, 1, -1, 1, 1],
      ...[5, 0, 0, 1, Number.NaN, 1, 1],
      ...[6, 0, 0, 1, '1', 1, 1],
      ...light(7),
    ]);
    expect(packed.count).toBe(2);
    expect([packed.spots[0], packed.spots[4]]).toEqual([1, 7]);
  });
});
