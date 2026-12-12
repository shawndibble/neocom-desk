import { describe, expect, it } from 'vitest';
import {
  cappedLight,
  MAX_POINT_LIGHTS,
  packPointLights,
  POINT_KNEE,
  POINT_PEAK,
} from './pointLights';
import { skinShaders } from './shaders';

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

describe('cappedLight', () => {
  const most = (light: readonly number[]) => Math.max(...light);

  it('leaves darkness and any light up to the knee as it is', () => {
    expect(cappedLight([0, 0, 0])).toEqual([0, 0, 0]);
    expect(cappedLight([0.1, 0.3, POINT_KNEE])).toEqual([0.1, 0.3, POINT_KNEE]);
  });

  it('is continuous at the knee', () => {
    expect(most(cappedLight([0, 0, POINT_KNEE + 1e-6]))).toBeCloseTo(POINT_KNEE, 5);
  });

  it('keeps rising past the knee and never passes the peak', () => {
    const levels = [0.6, 0.8, 1, 2, 8, 100, 5000].map((level) => most(cappedLight([level, 0, 0])));
    for (let i = 1; i < levels.length; i++)
      expect(levels[i]).toBeGreaterThanOrEqual(levels[i - 1]!);
    expect(levels[0]).toBeGreaterThan(POINT_KNEE);
    expect(levels[0]).toBeLessThan(0.6);
    expect(Math.max(...levels)).toBeLessThanOrEqual(POINT_PEAK);
    expect(levels.at(-1)).toBeCloseTo(POINT_PEAK, 6);
  });

  it('limits a light of one colour as it does a white one, by its brightest channel', () => {
    expect(most(cappedLight([40, 0, 0]))).toBeCloseTo(most(cappedLight([40, 40, 40])), 9);
  });

  it('keeps the hue: every channel is scaled alike', () => {
    const [red, green, blue] = cappedLight([3, 1.5, 0.75]) as [number, number, number];
    expect(red / green).toBeCloseTo(2, 9);
    expect(green / blue).toBeCloseTo(2, 9);
  });

  it('is the limit the hull shader applies, with the same knee and peak', () => {
    const fragment = skinShaders[1];
    expect(fragment).toContain(`const float POINT_KNEE = ${POINT_KNEE.toFixed(4)};`);
    expect(fragment).toContain(`const float POINT_PEAK = ${POINT_PEAK.toFixed(4)};`);
    expect(fragment).toContain('float most = max(shed.r, max(shed.g, shed.b));');
    expect(fragment).toContain('return cappedLight(lit * surface * (POINT_GAIN / PI));');
  });
});
