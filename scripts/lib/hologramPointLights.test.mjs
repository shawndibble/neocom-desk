import { describe, expect, it } from 'vitest';
import {
  hazeLights,
  pickPointLights,
  pointLightEntry,
  POINT_LIGHT_CAP,
  POINT_LIGHT_FLOOR,
  restLights,
  unflownProblems,
} from './hologramPointLights.mjs';
import { MAX_POINT_LIGHTS } from '../../src/features/fittings/ring/hologram/pointLights';

const scalar = (name, ...points) => ({
  class: 'Tr2CurveScalar',
  name,
  keys: points.map(([time, value]) => ({
    time,
    value,
    leftTangent: 0,
    rightTangent: 0,
    interpolation: 1,
  })),
});
const bind = (sourceObject, destinationObject, destinationAttribute, rest = {}) => ({
  class: 'TriValueBinding',
  sourceObject,
  sourceAttribute: 'currentValue',
  destinationObject,
  destinationAttribute,
  ...rest,
});
const point = (over = {}) => ({
  class: 'Tr2PointLight',
  position: [0, 0, 0],
  radius: 10,
  color: [1, 0.5, 0.25, 1],
  brightness: 2,
  ...over,
});
const container = (over = {}) => ({ class: 'EveChildContainer', ...over });
const LOOP = [{ class: 'Tr2ActionPlayCurveSet', curveSetName: 'NormalLoop' }];
const close = (values, expected) =>
  values.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 4));

describe('restLights', () => {
  it('gives a still light its colour times its brightness and its radius, placed in the hull', () => {
    const root = container({
      objects: [
        container({
          translation: [1, 2, 3],
          rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2],
          lights: [point({ position: [4, 0, 0] })],
        }),
      ],
    });
    const { lights, skipped } = restLights(root, { translation: [10, 0, 0] });
    expect(skipped).toEqual([]);
    expect(lights).toHaveLength(1);
    close(lights[0].at, [11, 6, 3]);
    expect(lights[0].radius).toBeCloseTo(10);
    close(lights[0].light, [20, 10, 5]);
  });

  it('halves a flickering light by its noise, and widens it with the frame it sits in', () => {
    const root = container({
      scaling: [2, 2, 2],
      lights: [point({ noiseAmplitude: 0.25 })],
    });
    const [{ radius, light }] = restLights(root, { scaling: [3, 3, 3] }).lights;
    expect(radius).toBe(30);
    close(light, [2 * 0.125 * 30, 0.125 * 30, 0.5 * 0.125 * 30]);
  });

  it('colours a light by the faction colour it is bound to, and holds a pulse at its mean', () => {
    const light = point({ color: [9, 9, 9, 1], brightness: 9 });
    const pulse = scalar('pulse', [0, 0], [1, 1], [2, 1], [3, 0], [4, 0]);
    const inherit = { class: 'EveChildInheritProperties' };
    const root = container({
      lights: [light],
      curveSets: [
        {
          name: 'play_start',
          bindings: [
            { ...bind(inherit, light, 'color', { scale: 0.5 }), sourceAttribute: 'Reactor' },
          ],
        },
        {
          name: 'NormalLoop',
          playOnLoad: false,
          curves: [pulse],
          bindings: [bind(pulse, light, 'brightness', { scale: 8 })],
        },
        {
          name: 'Warp',
          playOnLoad: false,
          bindings: [bind(scalar('off', [0, 0]), light, 'brightness')],
        },
      ],
    });
    const [lit] = restLights(root, {}, LOOP, { Reactor: [2, 4, 6] }).lights;
    close(lit.light, [1 * 4 * 10, 2 * 4 * 10, 3 * 4 * 10]);
    expect(light.brightness).toBe(9);
    expect(restLights(root, {}, [], { Reactor: [2, 4, 6] }).lights[0].light[0]).toBeCloseTo(90);
  });

  it('weighs a colour that changes with the pulse by the brightness it has then', () => {
    const light = point();
    const level = scalar('level', [0, 0], [1, 0], [1, 2], [2, 2]);
    const red = scalar('r', [0, 0], [1, 0], [1, 1], [2, 1]);
    const hue = { class: 'Tr2CurveColor', r: red, g: scalar('g', [0, 1]), b: scalar('b', [0, 0]) };
    const root = container({
      lights: [light],
      curveSets: [
        {
          name: 'NormalLoop',
          playOnLoad: false,
          curves: [level, hue],
          bindings: [bind(level, light, 'brightness'), bind(hue, light, 'color')],
        },
      ],
    });
    const [lit] = restLights(root, {}, LOOP).lights;
    expect(lit.light[0]).toBeCloseTo(10, 0);
    expect(lit.light[1]).toBeCloseTo(10, 0);
    expect(lit.light[2]).toBe(0);
  });

  it('plays a curve another set owns over the time that set plays it', () => {
    const [left, right] = [point(), point()];
    const pulse = scalar('pulse', [0, 0], [2, 2]);
    const loop = (light, curves) => ({
      name: 'NormalLoop',
      playOnLoad: false,
      curves,
      bindings: [bind(pulse, light, 'brightness')],
    });
    const root = container({
      objects: [
        container({ lights: [left], curveSets: [loop(left, [pulse])] }),
        container({ lights: [right], curveSets: [loop(right)] }),
      ],
    });
    const lights = restLights(root, {}, LOOP).lights;
    expect(lights[0].light[0]).toBeCloseTo(10);
    expect(lights[1].light).toEqual(lights[0].light);
  });

  it('does not widen the light of a lamp that says its brightness is not scaled', () => {
    const root = container({ lights: [point({ scaleBrightness: false })] });
    const [lit] = restLights(root).lights;
    expect(lit.radius).toBeCloseTo(10);
    close(lit.light, [2, 1, 0.5]);
  });

  it('leaves out every light of a file with a curve set or a binding it could not read', () => {
    const UNREAD = 'a light driven by a part of its file that is not read';
    const lamp = point();
    const lit = (curveSets) =>
      restLights(container({ lights: [lamp], objects: [container({ curveSets })] }), {}, LOOP);
    expect(lit([{ class: 'TriCurveSet', unread: true }])).toEqual({
      lights: [],
      skipped: [UNREAD],
    });
    const set = (bindings) => ({ class: 'TriCurveSet', name: 'NormalLoop', curves: [], bindings });
    expect(lit([set([{ class: 'TriValueBinding', unread: true }])]).skipped).toEqual([UNREAD]);
    expect(lit([set([null])]).lights).toHaveLength(1);
  });

  it('leaves out a light that a binding with no source writes to, and keeps the others', () => {
    const lamp = point();
    const other = point({ position: [5, 0, 0] });
    const root = container({
      lights: [lamp, other],
      curveSets: [
        {
          class: 'TriCurveSet',
          name: 'NormalLoop',
          bindings: [bind(undefined, lamp, 'brightness')],
        },
      ],
    });
    const { lights, skipped } = restLights(root, {}, LOOP);
    expect(lights).toHaveLength(1);
    close(lights[0].at, [5, 0, 0]);
    expect(skipped).toEqual(['a light driven by a part of its file that is not read']);
  });

  it('leaves out a light that is dark, hidden or on a part that turns to the camera', () => {
    const root = container({
      objects: [
        container({ lights: [point({ brightness: 0 })] }),
        container({ lights: [point({ radius: 0 })] }),
        container({ display: false, lights: [point()] }),
        container({
          transformModifiers: [{ class: 'EveChildModifierHalo' }],
          objects: [container({ lights: [point()] })],
        }),
        container({ transformModifiers: [{ class: 'EveChildModifierHalo' }] }),
      ],
    });
    expect(restLights(root)).toEqual({ lights: [], skipped: ['a light on a part that turns'] });
  });

  it('names what it cannot settle and keeps the lights it can', () => {
    const [bound, boned, tinted, driven, odd] = [1, 2, 3, 4, 5].map(() => point());
    boned.boneIndex = 2;
    const scale = bind(scalar('one', [0, 1]), driven, 'brightness');
    const root = container({
      lights: [
        point(),
        bound,
        boned,
        tinted,
        driven,
        odd,
        { class: 'Tr2SpotLight' },
        { unread: true },
      ],
      objects: [{ class: 'EveChildParticleSystem', unread: true }],
      curveSets: [
        {
          name: 'play_start',
          bindings: [
            bind({ unread: true }, bound, 'brightness'),
            {
              ...bind({ class: 'EveChildInheritProperties' }, tinted, 'color'),
              sourceAttribute: 'Hull',
            },
            scale,
            bind({ class: 'Tr2CurveScalarExpression' }, odd, 'brightness'),
          ],
        },
      ],
      controllers: [
        {
          variables: [{ name: 'Strength', defaultValue: 1 }],
          stateMachines: [
            {
              states: [
                {
                  name: 'on',
                  actions: [
                    {
                      class: 'Tr2ActionAnimateCurveSet',
                      value: 'Strength',
                      curveSet: { bindings: [bind(scalar('s', [0, 1]), scale, 'scale')] },
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    const { lights, skipped } = restLights(root, {}, [], {});
    expect(lights).toHaveLength(1);
    expect(skipped.toSorted()).toEqual(
      [
        'a light bound to a bone',
        'a light driven by a part of its file that is not read',
        'a light driven by what the ship does',
        'a light it could not read',
        'a light of the faction colour Hull, which the faction lacks',
        'a spot light',
        'a light driven by a Tr2CurveScalarExpression',
        'whatever a part of its file that is not read lights',
      ].toSorted()
    );
  });
});

const hazeSet = (over = {}) => ({
  class: 'EveSOFDataHullHazeSet',
  items: [
    {
      position: [0, 10, 100],
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      scaling: [2, 5, 3],
      colorType: 12,
      lights: [{ translation: [0, 0, 4], intensity: 8, outerScaleMultiplier: 3 }, {}],
    },
  ],
  ...over,
});

describe('hazeLights', () => {
  const colors = { Hull: [1, 0.5, 0], Primary: [0, 0, 2] };

  it('places each light of a shown haze set, as wide as its item and coloured by the faction', () => {
    const { lights, skipped } = hazeLights([hazeSet()], colors, ['primary']);
    expect(skipped).toEqual([]);
    close(lights[0].at, [4, 10, 100]);
    expect(lights[0].radius).toBe(15);
    close(lights[0].light, [8 * 15, 4 * 15, 0]);
    close(lights[1].at, [0, 10, 100]);
    expect(lights[1].radius).toBe(10);
    close(lights[1].light, [10, 5, 0]);
  });

  it('uses the primary colour and the primary group when the file names none', () => {
    const bare = { items: [{ lights: [{}] }] };
    expect(hazeLights([bare], colors, ['primary']).lights[0].light).toEqual([0, 0, 4]);
    expect(hazeLights([hazeSet({ visibilityGroup: 'fx' })], colors, ['primary']).lights).toEqual(
      []
    );
    expect(hazeLights([hazeSet({ visibilityGroup: 'fx' })], colors, ['fx']).lights).toHaveLength(2);
  });

  it('names the lights it leaves out', () => {
    const item = (over, light = {}) => ({ colorType: 12, lights: [light], ...over });
    const { lights, skipped } = hazeLights(
      [
        {
          items: [
            item({ boneIndex: 3 }),
            item({ boosterGainInfluence: true }),
            item({}, { saturation: 0.5 }),
            item({ colorType: 14 }),
            item({ unreadable: true }),
            item({ boneIndex: 0xffffffff }),
            undefined,
          ],
        },
        { unreadable: true },
      ],
      colors,
      ['primary']
    );
    expect(lights).toHaveLength(1);
    expect(skipped.toSorted()).toEqual([
      'a haze light bound to a bone',
      'a haze light it could not read',
      'a haze light of the faction colour Reactor, which the faction lacks',
      'a haze light that follows the engines',
      'a haze light whose colour is thinned',
    ]);
  });
});

describe('pointLightEntry', () => {
  const lit = (level, x = 0) => ({ at: [x, 0, 0], radius: 10, light: [level, 0, level / 2] });

  it('writes each light in hull units, brightest first', () => {
    expect(pointLightEntry([lit(1, 30), lit(4, 10)], [10, 0, 0], 20).entry).toEqual([
      0, 0, 0, 0.5, 4, 0, 2, 1, 0, 0, 0.5, 1, 0, 0.5,
    ]);
  });

  it('joins lights that share a place and a reach into one', () => {
    expect(pointLightEntry([lit(1, 5), lit(2, 5), lit(2, 6)], [0, 0, 0], 1).entry).toEqual([
      5, 0, 0, 10, 3, 0, 1.5, 6, 0, 0, 10, 2, 0, 1,
    ]);
  });

  const row = (levels) => levels.map((level, x) => lit(level, x));
  const kept = (levels) => {
    const { entry, dropped } = pointLightEntry(row(levels), [0, 0, 0], 1);
    return [entry.length / 7, dropped];
  };

  const run = (level, count) => Array.from({ length: count }, () => level);

  it('keeps the brightest the ring has room for and counts the rest', () => {
    expect(kept([...run(9, POINT_LIGHT_CAP - 2), 2, 2, 1])).toEqual([POINT_LIGHT_CAP, 1]);
    expect(kept([3, 2, 1])).toEqual([3, 0]);
  });

  it('drops whole a group of equally bright lights that the cap would cut', () => {
    expect(kept([...run(9, POINT_LIGHT_CAP - 2), 2, 2, 2, 2])).toEqual([POINT_LIGHT_CAP - 2, 4]);
    expect(kept([9, ...run(2, POINT_LIGHT_CAP)])).toEqual([1, POINT_LIGHT_CAP]);
  });

  it('never empties a hull: the brightest group is cut at the cap when it alone passes it', () => {
    const flood = run(5, POINT_LIGHT_CAP + 4);
    expect(kept(flood)).toEqual([POINT_LIGHT_CAP, 4]);
    const { entry } = pointLightEntry(row(flood), [0, 0, 0], 1);
    expect(entry.filter((_, i) => i % 7 === 0)).toEqual(
      Array.from({ length: POINT_LIGHT_CAP }, (_, x) => x)
    );
  });

  it('leaves out a light too faint to show, counted apart from the cap', () => {
    const { entry, dropped, faint } = pointLightEntry(
      row([POINT_LIGHT_FLOOR * 3, POINT_LIGHT_FLOOR, POINT_LIGHT_FLOOR * 0.9, 0.1]),
      [0, 0, 0],
      1
    );
    expect([entry.length / 7, dropped, faint]).toEqual([2, 0, 2]);
  });

  it('weighs faint lights at one place as the one light they add up to', () => {
    const half = lit(POINT_LIGHT_FLOOR * 0.6);
    expect(pointLightEntry([half, half], [0, 0, 0], 1)).toMatchObject({ faint: 0, dropped: 0 });
    expect(pointLightEntry([half], [0, 0, 0], 1)).toEqual({ entry: [], dropped: 0, faint: 1 });
  });

  it('does not split a mirrored pair that straddles the cap', () => {
    const port = { ...lit(2, 40), at: [40, 3, 0] };
    const starboard = { ...lit(2, 40), at: [40, -3, 0] };
    const brighter = row(run(9, POINT_LIGHT_CAP - 1));
    const { entry, dropped } = pointLightEntry([...brighter, port, starboard], [0, 0, 0], 1);
    expect([entry.length / 7, dropped]).toEqual([POINT_LIGHT_CAP - 1, 2]);
    expect(entry.filter((_, i) => i % 7 === 0)).not.toContain(40);
  });

  it('takes the floor before the cap: a faint light is never counted against the cap', () => {
    const faint = run(POINT_LIGHT_FLOOR / 2, 2);
    const {
      entry,
      dropped,
      faint: tooFaint,
    } = pointLightEntry(row([...run(9, POINT_LIGHT_CAP - 1), ...faint]), [0, 0, 0], 1);
    expect([entry.length / 7, dropped, tooFaint]).toEqual([POINT_LIGHT_CAP - 1, 0, 2]);
    const full = pointLightEntry(row([...run(9, POINT_LIGHT_CAP), ...faint]), [0, 0, 0], 1);
    expect([full.entry.length / 7, full.dropped, full.faint]).toEqual([POINT_LIGHT_CAP, 0, 2]);
  });

  it('caps a hull at what the ring shader takes', () => {
    expect(POINT_LIGHT_CAP).toBe(MAX_POINT_LIGHTS);
  });
});

describe('pickPointLights', () => {
  const reader = {
    lights: async (controllers, item, colors) => {
      if (item.redFilePath === 'broken.red') throw new Error('not a .black file');
      return {
        lights: [{ at: [0, 0, 0], radius: 5, light: colors.Reactor }],
        skipped: item.redFilePath === 'spot.red' ? ['a spot light'] : [],
      };
    },
  };
  const pick = (over = {}) => ({
    sets: [
      { visibilityGroup: 'primary', items: [{ redFilePath: 'a.red' }] },
      { visibilityGroup: 'fx', items: [{ redFilePath: 'spot.red' }] },
    ],
    haze: [],
    controllers: [],
    centre: [0, 0, 0],
    size: 10,
    ...over,
  });

  it('gives each hull it is handed its lights once for each faction that flies it', async () => {
    const { pointLights, problems } = await pickPointLights({
      reader,
      picks: { hulk: pick(), bare: pick({ sets: [] }) },
      types: [
        ['hulk', 'blue'],
        ['hulk', 'blue'],
        ['hulk', 'orange'],
        ['bare', 'blue'],
      ],
      factionGroups: { blue: ['primary'], orange: ['primary', 'fx'] },
      factionColors: { blue: { Reactor: [0, 0, 3] }, orange: { Reactor: [3, 1, 0] } },
    });
    expect(pointLights).toEqual({
      hulk: {
        blue: [0, 0, 0, 0.5, 0, 0, 3],
        orange: [0, 0, 0, 0.5, 6, 2, 0],
      },
    });
    expect(problems).toEqual(['point lights left out on 1 hulls (hulk): a spot light']);
  });

  it('names a hull whose lights are too faint to show', async () => {
    const { pointLights, problems } = await pickPointLights({
      reader,
      picks: { hulk: pick() },
      types: [['hulk', 'blue']],
      factionGroups: { blue: ['primary'] },
      factionColors: { blue: { Reactor: [0, 0, POINT_LIGHT_FLOOR / 2] } },
    });
    expect(pointLights).toEqual({});
    expect(problems).toEqual([
      `point lights left out on 1 hulls (hulk): too faint to show, under a level of ${POINT_LIGHT_FLOOR}`,
    ]);
  });

  it('reports a set or a file it could not read and lights the rest', async () => {
    const { pointLights, problems } = await pickPointLights({
      reader,
      picks: {
        hulk: pick({
          sets: [
            { visibilityGroup: 'primary', items: [{ redFilePath: 'broken.red' }] },
            { visibilityGroup: 'primary', unreadable: true, items: [] },
            { visibilityGroup: 'primary', items: [{ redFilePath: 'a.red' }] },
          ],
        }),
      },
      types: [['hulk', 'blue']],
      factionGroups: { blue: ['primary'] },
      factionColors: { blue: { Reactor: [0, 0, 3] } },
    });
    expect(pointLights.hulk.blue).toHaveLength(7);
    expect(problems.toSorted()).toEqual([
      'point lights left out on 1 hulls (hulk): a child set could not be read',
      'point lights left out on 1 hulls (hulk): not a .black file',
    ]);
  });
});

describe('unflownProblems', () => {
  const flown = new Set(['hulk', 'nyx']);

  it('says nothing when every hull named is one a ship flies, built now or not', () => {
    expect(unflownProblems('point lights', ['nyx'], flown)).toEqual([]);
    expect(unflownProblems('point lights', [], flown)).toEqual([]);
  });

  it('names a hull no ship flies, so a mistyped name is not silently lit', () => {
    expect(unflownProblems('glow decals', ['nyx', 'nix', 'hulc'], flown)).toEqual([
      'glow decals are switched off for nix, hulc, which no ship flies: check the name',
    ]);
  });
});
