import { describe, expect, it } from 'vitest';
import { EFFECT_VERTEX_CAP, FLARE, SHADERS } from './hologramEffects.mjs';
import {
  pickSmartLights,
  restSmartLights,
  SMART_BEAM_CAP,
  SMART_FLARE_CAP,
  smartLightEntries,
  smartLightEntry,
  smartLightMeshes,
  WIDEST_FLARE,
} from './hologramSmartLights.mjs';

const COLORS = { PrimaryLight: [1, 0.5, 0.25], PrimarySpotlight: [0.2, 0.4, 0.8] };
const PRIMARY_LIGHT = 18;
const PRIMARY_SPOTLIGHT = 36;
const FORWARD = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
const close = (values, expected) =>
  values.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 4));
const quad = (over = {}) => ({
  class: 'EveSmartLightQuad',
  effect: { class: 'Tr2Effect', effectFilePath: FLARE },
  brightness: 0.5,
  staticQuadScale: [10, 4, 10],
  ...over,
});
const color = (over = {}) => ({ class: 'EveSmartLightAttributeModifierColor', ...over });
const listener = (variableName, attributeModifiers, over = {}) => ({
  class: 'EveSmartLightAttributeModifierControllerVariableListener',
  variableName,
  attributeModifiers,
  ...over,
});
const camera = (attributeModifiers, over = {}) => ({
  class: 'EveSmartLightAttributeModifierCameraDependency',
  useCameraPlacement: true,
  inversePlacementFormula: true,
  attributeModifiers,
  ...over,
});
const beam = (over = {}) => ({
  class: 'EveSmartLightMesh',
  rotationConstraint: 2,
  shaderParamColorName: 'DiffuseColor',
  staticOffsetScale: [10, 30, 10],
  mesh: {
    class: 'Tr2InstancedMesh',
    geometryResPath: 'res:/plane.gr2',
    additiveAreas: [
      {
        class: 'Tr2MeshArea',
        effect: {
          class: 'Tr2Effect',
          effectFilePath: `${SHADERS}ubershaderinstanced.fx`,
          options: [
            ['DIFFUSE_MAP_COUNT', 'ONE'],
            ['UBER_DEPTH', 'UBER_DEPTH_ON'],
          ],
          constParameters: [{ name: 'FresnelFactors', value: [1, -0.35, -1, 0] }],
          resources: [
            { name: 'DiffuseMap1', resourcePath: 'res:/white.dds' },
            { name: 'MaskMap', resourcePath: 'res:/spot.dds' },
          ],
        },
      },
    ],
  },
  ...over,
});
const lightSet = (lightGroups, over = {}) => ({
  class: 'EveChildSmartLightSet',
  distribution: {
    class: 'EveBaseDistributionMethod',
    placementGenerators: [
      { class: 'EveDistributionPlacementGeneratorParentLocators', locatorSetName: 'spots' },
    ],
    spawnTriggers: [{ class: 'EveDistributionSpawnerBurst' }],
  },
  lightGroups,
  ...over,
});
const file = (...objects) => ({ class: 'EveChildContainer', objects });
const SPOTS = [
  {
    name: 'spots',
    locators: [{ position: [1, 2, 3], rotation: FORWARD, scaling: [0.5, 0.5, 0.5] }],
  },
];
const rest = (groups, locatorSets = SPOTS, over = {}) =>
  restSmartLights(file(lightSet(groups, over)), {}, locatorSets, COLORS);

describe('restSmartLights', () => {
  it('puts a flare on each locator of the set the file names, sized by the locator', () => {
    const { flares, skipped } = rest([
      quad({
        useFactionColor: true,
        factionColor: PRIMARY_LIGHT,
        staticOffsetTranslation: [0, 2, 0],
      }),
    ]);
    expect(skipped).toEqual([]);
    expect(flares).toHaveLength(1);
    close(flares[0].at, [1, 2, 5]);
    close(flares[0].size, [5, 2]);
    close(flares[0].light, [0.5, 0.25, 0.125]);
    close(flares[0].aim, [0, 0, 1]);
    expect(flares[0].fade).toBeNull();
  });

  it('draws nothing for a set whose locators the hull lacks', () => {
    expect(rest([quad()], [{ name: 'other', locators: SPOTS[0].locators }]).flares).toEqual([]);
  });

  it('takes its own colour when it has no faction colour, and the shared one inside a group', () => {
    const own = rest([quad({ customColor: [0.2, 0.4, 0.6, 1] })]);
    close(own.flares[0].light, [0.1, 0.2, 0.3]);
    const shared = rest([
      {
        class: 'EveSmartLightColorShareGroup',
        useFactionColor: true,
        factionColor: PRIMARY_SPOTLIGHT,
        lightGroups: [quad({ customColor: [1, 0, 0, 1] })],
      },
    ]);
    close(shared.flares[0].light, [0.1, 0.2, 0.4]);
  });

  it('falls back to its own colour for a faction colour past the ones a faction has', () => {
    const { flares } = rest([
      quad({ useFactionColor: true, factionColor: 43, customColor: [0, 1, 0, 1] }),
    ]);
    close(flares[0].light, [0, 0.5, 0]);
  });

  it('leaves out a light whose faction colour the faction lacks, and says so', () => {
    const { flares, skipped } = rest([quad({ useFactionColor: true, factionColor: 19 })]);
    expect(flares).toEqual([]);
    expect(skipped).toEqual([
      'a light of the faction colour SecondaryLight, which the faction lacks',
    ]);
  });

  it('keeps a light that only goes dark when the ship docks or warps', () => {
    const { flares } = rest([
      quad({
        customColor: [1, 1, 1, 1],
        attributeModifiers: [
          listener('isDocked', [color({ brightnessMultiplier: 0, blendValue: 0 })]),
          listener('IsWarping', [color({ blendColor: [1, 0, 0, 1] })]),
        ],
      }),
    ]);
    close(flares[0].light, [0.5, 0.5, 0.5]);
  });

  it('refuses a light that follows a variable the ship at rest does not set', () => {
    const { flares, skipped } = rest([
      quad({ attributeModifiers: [listener('isSieged', [color({ brightnessMultiplier: 0 })])] }),
      quad({ attributeModifiers: [listener(undefined, [color()])] }),
      quad({ attributeModifiers: [listener('toString', [color()])] }),
    ]);
    expect(flares).toEqual([]);
    expect(skipped).toEqual([
      'a light that follows isSieged',
      'a light that follows nothing',
      'a light that follows toString',
    ]);
  });

  it('takes the value a ship in space sends, whatever the listener starts at', () => {
    const dims = [color({ brightnessMultiplier: 0, blendValue: 0 })];
    const { flares } = rest([
      quad({ attributeModifiers: [listener('IsWarping', dims, { value: 1, defaultValue: 1 })] }),
      quad({
        attributeModifiers: [
          listener('IsWarping', dims, { defaultValue: 1, invertReceivedValue: true }),
        ],
      }),
      quad({ attributeModifiers: [listener('IsWarping', dims, { invertReceivedValue: true })] }),
    ]);
    expect(flares).toHaveLength(1);
  });

  it('aims a flare along the +Y of its locator, however the locator is turned', () => {
    const half = Math.SQRT1_2;
    const turned = (rotation) =>
      rest([quad()], [{ name: 'spots', locators: [{ position: [0, 0, 0], rotation }] }]).flares[0]
        .aim;
    close(turned([0, 0, 0, 1]), [0, 1, 0]);
    close(turned([0, 0, half, half]), [-1, 0, 0]);
    close(turned([half, 0, 0, half]), [0, 0, 1]);
    close(turned([-half, 0, 0, half]), [0, 0, -1]);
  });

  it('keeps the fade of a flare within what the shader can show', () => {
    const { flares } = rest([
      quad({
        customColor: [1, 1, 1, 1],
        attributeModifiers: [
          camera([color({ brightnessMultiplier: 0, blendValue: 3 })], { attributeMultiplier: 4 }),
        ],
      }),
    ]);
    expect(flares[0].fade.reach).toBe(1);
    expect(flares[0].fade.blend).toBe(1);
  });

  it('drops a light that is dark until the ship docks', () => {
    const docking = listener('isDocked', [color({ brightnessMultiplier: 0, blendValue: 0 })], {
      invertReceivedValue: true,
    });
    const { flares, beams, lamps, skipped } = rest([
      quad({ attributeModifiers: [docking] }),
      {
        class: 'EveSmartLightColorShareGroup',
        attributeModifiers: [docking],
        lightGroups: [quad(), beam(), { class: 'EveSmartLightSpotLight' }],
      },
    ]);
    expect({ flares, beams, lamps, skipped }).toEqual({
      flares: [],
      beams: [],
      lamps: 0,
      skipped: [],
    });
  });

  it('holds a colour that follows the speed at its standing value', () => {
    const { flares } = rest([
      quad({
        customColor: [1, 1, 1, 1],
        attributeModifiers: [
          listener(
            'IsWarping',
            [
              {
                class: 'EveSmartLightAttributeModifierExpressionBucket',
                expression: 'min(1.0, (shipSpeed*0.5)/max(shipMaxSpeed, 1.0))',
                attributeModifiers: [color({ blendColor: [1, 0, 0, 1] })],
              },
            ],
            { invertReceivedValue: true }
          ),
        ],
      }),
    ]);
    close(flares[0].light, [0.5, 0.5, 0.5]);
  });

  it('applies a colour change that is on at rest', () => {
    const { flares } = rest([
      quad({
        customColor: [1, 1, 1, 1],
        attributeModifiers: [
          color({ blendColor: [1, 0, 0, 1], blendValue: 0.5, brightnessMultiplier: 0.5 }),
        ],
      }),
    ]);
    close(flares[0].light, [0.25, 0.125, 0.125]);
  });

  it('hands a flare that dims off its axis to the shader, with the colour it turns to', () => {
    const { flares } = rest([
      quad({
        customColor: [1, 1, 1, 1],
        attributeModifiers: [
          camera([
            color({ brightnessMultiplier: 0, useFactionColor: true, factionColor: PRIMARY_LIGHT }),
            { class: 'EveSmartLightAttributeModifierNoise' },
          ]),
        ],
      }),
    ]);
    close(flares[0].light, [0.5, 0.5, 0.5]);
    expect(flares[0].fade.facing).toBe(true);
    expect(flares[0].fade.reach).toBe(1);
    expect(flares[0].fade.blend).toBe(1);
    close(flares[0].fade.toward, [0.5, 0.25, 0.125]);
  });

  it('refuses a view change it cannot draw', () => {
    const { flares, skipped } = rest([
      quad({ attributeModifiers: [camera([color({ brightnessMultiplier: 0.5 })])] }),
      quad({
        attributeModifiers: [
          camera([color({ brightnessMultiplier: 0 })], { useCameraDistance: true }),
        ],
      }),
    ]);
    expect(flares).toEqual([]);
    expect(skipped).toEqual(['a light that changes with the view in a way that is not drawn']);
  });

  it('lays a beam along the locator, scaled by it, in the shared colour', () => {
    const { beams, skipped } = rest([
      {
        class: 'EveSmartLightColorShareGroup',
        useFactionColor: true,
        factionColor: PRIMARY_SPOTLIGHT,
        lightGroups: [beam({ staticOffsetTranslation: [0, -1, 0] })],
      },
    ]);
    expect(skipped).toEqual([]);
    expect(beams).toHaveLength(1);
    expect(beams[0].mesh).toBe('res:/plane.gr2');
    expect(beams[0].maps).toEqual(['res:/white.dds', 'res:/spot.dds']);
    expect(beams[0].facing).toBe(true);
    close(beams[0].color, [0.2, 0.4, 0.8]);
    close(beams[0].fresnel, [1, -0.35, -1]);
    close(beams[0].frame.slice(0, 3), [5, 0, 0]);
    close(beams[0].frame.slice(4, 7), [0, 0, 15]);
    close(beams[0].frame.slice(12, 15), [1, 2, 2]);
  });

  it('refuses a beam that does not turn to the eye or is drawn by another shader', () => {
    const other = beam();
    other.mesh = {
      ...other.mesh,
      additiveAreas: [{ effect: { effectFilePath: 'res:/other.fx' } }],
    };
    const { beams, skipped } = rest([beam({ rotationConstraint: 0 }), other]);
    expect(beams).toEqual([]);
    expect(skipped).toEqual([
      'a light beam that does not turn to the eye',
      'a light beam drawn by a shader that is not read',
    ]);
  });

  it('counts the real lights it does not cast', () => {
    const { lamps } = rest([
      { class: 'EveSmartLightPointLight' },
      { class: 'EveSmartLightSpotLight' },
    ]);
    expect(lamps).toBe(2);
  });

  it('reads the locators a set carries itself, placed by the file', () => {
    const own = lightSet([quad()], {
      distribution: {
        class: 'EveBaseDistributionMethod',
        placementGenerators: [
          {
            class: 'EveDistributionPlacementGeneratorLocators',
            locators: [
              {
                position: [1, 0, 0],
                rotation: [0, 0, 0, 1],
                scaling: [1, 1, 1],
                boneIndex: 0xffffffff,
              },
            ],
          },
        ],
      },
    });
    const { flares } = restSmartLights(file(own), { translation: [0, 10, 0] }, [], COLORS);
    close(flares[0].at, [1, 10, 0]);
  });

  it('leaves out the lights on a bone, and says so', () => {
    const { flares, skipped } = rest(
      [quad()],
      [{ name: 'spots', locators: [...SPOTS[0].locators, { position: [0, 0, 0], boneIndex: 3 }] }]
    );
    expect(flares).toHaveLength(1);
    expect(skipped).toEqual(['the lights on a bone']);
  });

  it('refuses a set whose lights come and go, or that a curve drives', () => {
    const steered = quad();
    const root = {
      class: 'EveChildContainer',
      curveSets: [{ class: 'TriCurveSet', bindings: [{ destinationObject: steered }] }],
      objects: [
        lightSet([steered]),
        lightSet([quad()], {
          distribution: {
            class: 'EveBaseDistributionMethod',
            placementGenerators: [],
            spawnTriggers: [{ class: 'EveDistributionSpawnerTriggerPlane' }],
          },
        }),
      ],
    };
    const { flares, skipped } = restSmartLights(root, {}, SPOTS, COLORS);
    expect(flares).toEqual([]);
    expect(skipped).toEqual([
      'a light set driven by a curve',
      'a light set whose lights come and go',
    ]);
  });

  it('refuses every set of a file with a curve set it could not read', () => {
    const root = {
      class: 'EveChildContainer',
      curveSets: [{ class: 'TriCurveSet', unread: true }],
      objects: [lightSet([quad()])],
    };
    expect(restSmartLights(root, {}, SPOTS, COLORS).skipped).toEqual([
      'a light set driven by a curve',
    ]);
  });
});

const MESHES = new Map([
  [
    'res:/plane.gr2',
    {
      vertices: [0, 1, 2, 3].map((corner) => ({
        position: [(corner & 1) - 0.5, corner >> 1, 0],
        normal: [0, 0, 1],
        uv: [corner & 1, 1 - (corner >> 1)],
      })),
      indices: [0, 1, 2, 2, 1, 3],
      groups: [[0, 2]],
    },
  ],
]);
const FILES = new Map([
  ['res:/white.dds', 'white.aa'],
  ['res:/spot.dds', 'spot.bb'],
]);

describe('smartLightEntry', () => {
  const found = rest([
    quad({ customColor: [1, 1, 1, 1] }),
    quad({
      customColor: [1, 1, 1, 1],
      attributeModifiers: [
        camera([color({ brightnessMultiplier: 0, blendColor: [1, 0, 0, 1], blendValue: 0.5 })]),
      ],
    }),
    beam({ customColor: [0.5, 0.5, 0.5, 1] }),
  ]);

  it('writes beams as effect layers and flares as rows of sixteen numbers, in the hull frame', () => {
    const { entry, lost, dropped } = smartLightEntry(found, MESHES, FILES, [1, 2, 3], 10);
    expect({ lost, dropped }).toEqual({ lost: 0, dropped: 0 });
    expect(entry.meshes).toHaveLength(1);
    expect(entry.layers).toHaveLength(1);
    expect(entry.layers[0]).toMatchObject({
      mesh: 0,
      first: 0,
      count: 6,
      facing: 1,
      maps: ['white.aa', 'spot.bb'],
    });
    expect(entry.flares).toEqual([
      [0, 0, 0, 0.5, 0.2, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0.5, 0.2, 0.5, 0.5, 0.5, 0, 0, 1, 1, 0.5, 0, 0, 0.5],
    ]);
  });

  it('writes every flare as sixteen numbers, the last eight zero when it does not fade', () => {
    const { entry } = smartLightEntry(found, MESHES, FILES, [0, 0, 0], 10);
    expect(entry.flares.map((row) => row.length)).toEqual([16, 16]);
    expect(entry.flares.every((row) => row.every(Number.isFinite))).toBe(true);
    expect(entry.flares[0].slice(8)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('keeps the first of equals when it trims', () => {
    const tied = {
      ...found,
      flares: Array.from({ length: SMART_FLARE_CAP + 2 }, (_, i) => ({
        ...found.flares[0],
        at: [i, 0, 0],
      })),
      beams: [],
    };
    const { entry } = smartLightEntry(tied, MESHES, FILES, [0, 0, 0], 1);
    expect(entry.flares.map((row) => row[0])).toEqual(
      Array.from({ length: SMART_FLARE_CAP }, (_, i) => i)
    );
  });

  it('drops its shortest beams, then all of them, to stay within the vertices a hull may carry', () => {
    const wide = new Map([...MESHES, ['res:/other.gr2', { ...MESHES.get('res:/plane.gr2') }]]);
    const long = found.beams[0];
    const short = {
      ...long,
      mesh: 'res:/other.gr2',
      frame: long.frame.map((value, i) => (i >= 4 && i < 8 ? value / 2 : value)),
    };
    const both = { ...found, beams: [short, long] };
    const all = smartLightEntry(both, wide, FILES, [0, 0, 0], 1, 8);
    expect(all.crowded).toBe(0);
    expect(all.entry.meshes).toHaveLength(2);
    const one = smartLightEntry(both, wide, FILES, [0, 0, 0], 1, 7);
    expect(one.crowded).toBe(1);
    expect(one.entry.meshes).toHaveLength(1);
    expect(one.entry.layers).toHaveLength(1);
    expect(one.entry.layers[0].frame[5]).toBe(all.entry.layers[0].frame[5]);
    const none = smartLightEntry(both, wide, FILES, [0, 0, 0], 1, 3);
    expect(none.crowded).toBe(2);
    expect(none.entry.meshes).toEqual([]);
    expect(none.entry.layers).toEqual([]);
    expect(none.entry.flares).toHaveLength(2);
  });

  it('keeps the largest when a hull has more than it may carry', () => {
    const many = {
      ...found,
      flares: Array.from({ length: SMART_FLARE_CAP + 3 }, (_, i) => ({
        ...found.flares[0],
        size: [i + 1, 1],
      })),
      beams: Array.from({ length: SMART_BEAM_CAP + 2 }, () => found.beams[0]),
    };
    const { entry, dropped } = smartLightEntry(many, MESHES, FILES, [0, 0, 0], 1);
    expect(dropped).toBe(5);
    expect(entry.flares).toHaveLength(SMART_FLARE_CAP);
    expect(entry.layers).toHaveLength(SMART_BEAM_CAP);
    expect(entry.flares[0][3]).toBe(SMART_FLARE_CAP + 3);
  });
});

describe('pickSmartLights', () => {
  const part = rest([
    quad({ customColor: [1, 1, 1, 1] }),
    beam(),
    { class: 'EveSmartLightSpotLight' },
  ]);
  const reader = {
    smartLights: async (item) => {
      if (item.redFilePath === 'lost') throw new Error('it is not among the files');
      return item.redFilePath === 'none' ? { flares: [], beams: [], lamps: 0, skipped: [] } : part;
    },
  };
  const pick = (path, visibilityGroup = 'primary') => ({
    sets: [{ visibilityGroup, items: [{ redFilePath: path }] }],
    locatorSets: [],
    centre: [0, 0, 0],
    size: 100,
  });
  const picks = {
    lit: pick('file'),
    plain: pick('none'),
    hidden: pick('file', 'event'),
    gone: pick('lost'),
  };
  const types = Object.keys(picks).map((hull) => [hull, 'navy']);

  it('gathers the lights of the sets a faction shows, per hull and faction', async () => {
    const { picked, problems } = await pickSmartLights({
      reader,
      picks,
      types,
      factionGroups: { navy: ['primary'] },
      factionColors: { navy: COLORS },
    });
    expect(Object.keys(picked)).toEqual(['lit']);
    expect(picked.lit.factions.navy.flares).toHaveLength(1);
    expect(problems).toEqual([
      'smart lights drawn without the light they cast on the hull on 1 hulls (lit)',
      'smart lights not drawn on 1 hulls (gone): it is not among the files',
    ]);
    expect(smartLightMeshes(picked)).toEqual({
      meshes: ['res:/plane.gr2'],
      textures: ['res:/white.dds', 'res:/spot.dds'],
    });
    const { smartLights } = smartLightEntries(picked, MESHES, FILES);
    expect(smartLights.lit.navy.layers).toHaveLength(1);
  });

  it('counts the vertices the hull already carries for its effects', async () => {
    const { picked } = await pickSmartLights({
      reader,
      picks,
      types,
      factionGroups: { navy: ['primary'] },
      factionColors: { navy: COLORS },
    });
    const full = smartLightEntries(picked, MESHES, FILES, { lit: EFFECT_VERTEX_CAP - 3 });
    expect(full.smartLights.lit.navy.layers).toEqual([]);
    expect(full.smartLights.lit.navy.flares).toHaveLength(1);
    expect(full.problems).toEqual([
      `lit: 1 light beams are left out, past the ${EFFECT_VERTEX_CAP} vertices a hull may carry`,
    ]);
    const room = smartLightEntries(picked, MESHES, FILES, { lit: EFFECT_VERTEX_CAP - 4 });
    expect(room.smartLights.lit.navy.layers).toHaveLength(1);
    expect(room.problems).toEqual([]);
  });

  it('leaves out a flare wider than the hull can take, and counts them', async () => {
    const small = { ...pick('file'), size: 5 / WIDEST_FLARE - 0.01 };
    const fits = { ...pick('file'), size: 5 / WIDEST_FLARE };
    const { picked, problems } = await pickSmartLights({
      reader,
      picks: { small, fits },
      types: [
        ['small', 'navy'],
        ['fits', 'navy'],
      ],
      factionGroups: { navy: ['primary'] },
      factionColors: { navy: COLORS },
    });
    expect(picked.small.factions.navy.flares).toEqual([]);
    expect(picked.small.factions.navy.beams).toHaveLength(1);
    expect(picked.fits.factions.navy.flares).toHaveLength(1);
    expect(problems).toContain(
      `smart lights drawn without 1 flares wider than ${WIDEST_FLARE} of the hull on 1 hulls (small)`
    );
  });

  it('says when a set could not be read or the faction has no colours', async () => {
    const unreadable = {
      ...pick('file'),
      sets: [{ visibilityGroup: 'primary', unreadable: true }],
    };
    const { picked, problems } = await pickSmartLights({
      reader,
      picks: { unreadable, lit: pick('file'), plain: pick('none') },
      types: [
        ['unreadable', 'navy'],
        ['lit', 'bare'],
        ['plain', 'bare'],
      ],
      factionGroups: { navy: ['primary'], bare: ['primary'] },
      factionColors: { navy: COLORS },
    });
    expect(picked).toEqual({});
    expect(problems).toEqual([
      'smart lights not drawn on 1 hulls (unreadable): a child set could not be read',
      'smart lights not drawn on 1 hulls (lit): the faction bare has no colours',
    ]);
  });

  it('says when a beam lost its texture', async () => {
    const { picked } = await pickSmartLights({
      reader,
      picks,
      types,
      factionGroups: { navy: ['primary'] },
      factionColors: { navy: COLORS },
    });
    const { smartLights, problems } = smartLightEntries(picked, MESHES, new Map());
    expect(smartLights.lit.navy.layers).toEqual([]);
    expect(problems).toEqual(['lit: 1 light beams lack a mesh or a texture, so are not drawn']);
  });
});
