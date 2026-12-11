import { describe, expect, it } from 'vitest';
import { readChildSets } from '../hologram-skins/blackLights.mjs';
import {
  curveValue,
  effectDraws,
  effectEntries,
  effectEntry,
  effectMeshes,
  effectTextures,
  parseFactionGroups,
  restActions,
  restEffect,
  scalarAt,
} from './hologramEffects.mjs';

const FX = 'res:/graphics/effect/managed/space/specialfx/';
const scalar = (name, ...points) => ({
  class: 'Tr2CurveScalar',
  name,
  keys: points.map(([time, value, interpolation = 1]) => ({
    time,
    value,
    leftTangent: 0,
    rightTangent: 0,
    interpolation,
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
const state = (name, transitions = [], actions = []) => ({
  name,
  actions,
  transitions: transitions.map(([to, condition]) => ({ name: to, condition })),
});

describe('restActions', () => {
  it('follows a controller to the state a ship at rest settles in', () => {
    const play = { class: 'Tr2ActionPlayCurveSet', curveSetName: 'ShipStandard' };
    const states = [
      state('start', [['branch', 'StateTime() > 0.05']]),
      state('branch', [
        ['warp', 'IsWarping!=0'],
        ['idle', 'IsWarping==0'],
      ]),
      state('idle', [
        ['normal', 'InSiegeMode==0 && InAttackingMode==0'],
        ['siege', 'InSiegeMode!=0'],
      ]),
      state('normal', [['warp', 'IsWarping!=0']], [play]),
      state('warp', [], [{ class: 'Tr2ActionPlayCurveSet', curveSetName: 'Warp' }]),
    ];
    const controller = {
      variables: [{ name: 'IsWarping' }, { name: 'Strength', defaultValue: 1 }],
      stateMachines: [{ states, startState: states[0] }],
    };
    expect(restActions(controller)).toEqual([
      { action: play, variables: { IsWarping: 0, Strength: 1 } },
    ]);
  });

  it('stays in a state whose way out it cannot read', () => {
    const held = state('held', [['gone', 'IsAnimationPlaying("")==0']], [{ class: 'A' }]);
    const actions = restActions({ stateMachines: [{ states: [held, state('gone')] }] });
    expect(actions.map(({ action }) => action.class)).toEqual(['A']);
  });
});

describe('scalarAt', () => {
  it('holds the ends, steps, runs straight and eases between keys', () => {
    const curve = scalar('c', [1, 2, 0], [2, 4, 1], [4, 8, 2], [6, 0]);
    expect(scalarAt(curve, 0)).toBe(2);
    expect(scalarAt(curve, 1.5)).toBe(2);
    expect(scalarAt(curve, 3)).toBe(6);
    expect(scalarAt(curve, 5)).toBe(4);
    expect(scalarAt(curve, 9)).toBe(0);
    expect(scalarAt({}, 1)).toBe(0);
  });

  it('follows the tangents of an eased key and the time scale of the curve', () => {
    const eased = scalar('c', [0, 0, 2], [2, 0]);
    eased.keys[0].rightTangent = 1;
    expect(scalarAt(eased, 1)).toBeCloseTo(0.25);
    expect(scalarAt({ ...scalar('c', [0, 0], [1, 1]), timeScale: 2, timeOffset: 0.25 }, 1)).toBe(
      0.25
    );
  });
});

describe('curveValue', () => {
  it('reads vectors and colours by channel and holds noise at its middle', () => {
    const one = scalar('x', [0, 1]);
    expect(curveValue({ class: 'Tr2CurveVector3', x: one, z: one }, 0)).toEqual([1, 0, 1]);
    expect(curveValue({ class: 'Tr2CurveColor', r: one, a: one }, 0)).toEqual([1, 0, 0, 1]);
    expect(curveValue({ class: 'TriPerlinCurve', offset: 0.25, scale: 2 }, 0)).toBe(1.25);
    expect(curveValue({ class: 'TriPerlinCurve' }, 0)).toBe(0.5);
    expect(() => curveValue({ class: 'Tr2CurveColor', srgbOutput: true }, 0)).toThrow();
    expect(() => curveValue({ class: 'TriSineCurve' }, 0)).toThrow('TriSineCurve');
  });
});

function drivenEffect() {
  const fresnel = { class: 'Tr2Vector4Parameter', name: 'FresnelFactors', value: [0.1, 0, 0.5, 0] };
  const quad = { class: 'EveChildQuad', name: 'flare', brightness: 0, translation: [1, 0, 0] };
  const mesh = { class: 'EveChildMesh', name: 'arc', scaling: [3, 1, 3] };
  const energy = scalar('Energy', [0, 1], [0.375, 1], [5, 0]);
  const place = {
    class: 'Tr2CurveVector3',
    name: 'Place',
    x: scalar('x', [0, -6], [0.375, -6], [5, 0]),
  };
  const lit = bind(energy, fresnel, 'value.y', { scale: 0 });
  const shone = bind(energy, quad, 'brightness', { scale: 0 });
  const strength = scalar('Control', [0, 0], [1, 1]);
  const noise = { class: 'TriPerlinCurve', name: 'noise', offset: 0.25, scale: 2 };
  const flicker = bind(noise, fresnel, 'value.x', { scale: 0.5, offset: [1, 0, 0, 0] });
  const root = {
    class: 'EveChildContainer',
    name: 'root',
    objects: [mesh, quad],
    curveSets: [
      { name: 'play_start', curves: [noise], bindings: [flicker] },
      {
        name: 'ShipStandard',
        playOnLoad: false,
        curves: [energy, place],
        ranges: [
          { name: 'NormalLoop', endTime: 0.375 },
          { name: 'Warp', startTime: 0.375, endTime: 5 },
        ],
        bindings: [
          lit,
          shone,
          bind(energy, mesh, 'scaling.y', { scale: 7 }),
          bind(place, quad, 'translation'),
          bind(null, quad, 'brightness'),
        ],
      },
      { name: 'Unplayed', playOnLoad: false, bindings: [bind(energy, mesh, 'scaling.x')] },
    ],
    controllers: [
      {
        variables: [{ name: 'Strength', defaultValue: 1 }],
        stateMachines: [
          {
            states: [
              state(
                'on',
                [],
                [
                  {
                    class: 'Tr2ActionAnimateCurveSet',
                    value: 'Strength',
                    curveSet: {
                      curves: [strength],
                      bindings: [
                        bind(strength, lit, 'scale', { scale: 3 }),
                        bind(strength, shone, 'scale', { scale: 0.15 }),
                      ],
                    },
                  },
                  { class: 'Tr2ActionPlaySound' },
                ]
              ),
            ],
          },
        ],
      },
    ],
  };
  return { root, fresnel, quad, mesh };
}

const NORMAL = [
  { class: 'Tr2ActionPlayCurveSet', curveSetName: 'ShipStandard', rangeName: 'NormalLoop' },
];

describe('restEffect', () => {
  it('lets a controller set the strength its looping curves are played at', () => {
    const { root, fresnel, quad, mesh } = drivenEffect();
    expect(restEffect(root, NORMAL)).toEqual({ flickers: 1 });
    expect(fresnel.value).toEqual([1.625, 3, 0.5, 0]);
    expect(quad.brightness).toBeCloseTo(0.15);
    expect(quad.translation).toEqual([-6, 0, 0]);
    expect(mesh.scaling).toEqual([3, 7, 3]);
  });

  it('leaves alone what no controller plays', () => {
    const { root, fresnel, quad } = drivenEffect();
    restEffect(root, [
      { class: 'Tr2ActionPlayCurveSet', curveSetName: 'ShipStandard', rangeName: 'Absent' },
    ]);
    expect(fresnel.value[1]).toBe(0);
    expect(quad.brightness).toBe(0);
  });

  it('refuses an effect that moves at rest or is driven by what the ship does', () => {
    const moving = drivenEffect().root;
    expect(() =>
      restEffect(moving, [
        { class: 'Tr2ActionPlayCurveSet', curveSetName: 'ShipStandard', rangeName: 'Warp' },
      ])
    ).toThrow('its curve Energy moves');
    const driven = drivenEffect().root;
    driven.controllers[0].stateMachines[0].states[0].actions[0].value =
      'ShipSpeed()/ShipMaxSpeed()';
    expect(() => restEffect(driven, NORMAL)).toThrow('drives it by ShipSpeed()/ShipMaxSpeed()');
    const other = drivenEffect().root;
    other.controllers[0].stateMachines[0].states[0].actions.push({ class: 'Tr2ActionOverlay' });
    expect(() => restEffect(other, NORMAL)).toThrow('Tr2ActionOverlay');
  });
});

const uber = (over = {}) => ({
  effectFilePath: `${FX}ubershader.fx`,
  parameters: [{ name: 'FresnelFactors', value: [0.1, 3, 0.5, 0] }],
  constParameters: [
    { name: 'DiffuseColor', value: [0.2, 0.6, 0.7, 1] },
    { name: 'TextureScroll1', value: [0, -0.14, 0, 0] },
    { name: 'FresnelFactors', value: [9, 9, 9, 9] },
  ],
  resources: [
    { name: 'DiffuseMap1', resourcePath: 'res:/a.dds' },
    { name: 'DiffuseMap2', resourcePath: 'res:/b.dds' },
    { name: 'MaskMap', resourcePath: 'res:/m.dds' },
  ],
  ...over,
});
const meshNode = (areas, over = {}) => ({
  class: 'EveChildMesh',
  name: 'mesh',
  mesh: { geometryResPath: 'res:/geo.gr2', additiveAreas: areas },
  ...over,
});
const HALF = Math.SQRT1_2;

describe('effectDraws', () => {
  it('places each layer by its parents, with the values its shader is given', () => {
    const root = {
      class: 'EveChildContainer',
      name: 'root',
      translation: [9, 9, 9],
      lights: [{}, {}],
      objects: [
        {
          class: 'EveChildContainer',
          name: 'pylon',
          translation: [10, 0, 0],
          rotation: [0, HALF, 0, HALF],
          lights: [{}],
          objects: [
            meshNode([{ name: 'arc', effect: uber() }], {
              scaling: [3, 7, 3],
              transformModifiers: [{ class: 'EveChildModifierCameraOrientedRotationConstrained' }],
            }),
          ],
        },
      ],
    };
    const { layers, lights, skipped } = effectDraws(root, { translation: [0, 1, 0] });
    expect(lights).toBe(3);
    expect(skipped).toEqual([]);
    expect(layers).toHaveLength(1);
    expect(layers[0]).toMatchObject({
      mesh: 'res:/geo.gr2',
      first: 0,
      count: 1,
      facing: true,
      twoSided: false,
      clamp: false,
      maps: ['res:/a.dds', 'res:/b.dds', 'res:/m.dds'],
      color: [0.2, 0.6, 0.7],
      fresnel: [0.1, 3, 0.5],
      transforms: [
        [0, 0, 1, 1],
        [0, 0, 1, 1],
        [0, 0, 1, 1],
      ],
      scrolls: [
        [0, -0.14, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ],
    });
    const expected = [0, 0, -3, 0, 0, 7, 0, 0, 3, 0, 0, 0, 10, 1, 0, 1];
    layers[0].frame.forEach((value, i) => expect(value).toBeCloseTo(expected[i]));
  });

  it('reads the two-sided shader, one-map layers and a moved mask', () => {
    const twoSided = uber({ effectFilePath: `${FX}ubershadertwosided.fx` });
    const single = uber({
      options: [
        ['DIFFUSE_MAP_COUNT', 'ONE'],
        ['MASK_TRANSFORM', 'ON'],
        ['MASK_TEXTURE_SAMPLING', 'CLAMP'],
      ],
      constParameters: [
        { name: 'MaskTransform', value: [1, 2, 3, 4] },
        { name: 'TextureTransform2', value: [5, 5, 5, 5] },
      ],
    });
    const { layers } = effectDraws({
      class: 'EveChildContainer',
      objects: [
        meshNode([
          { effect: twoSided, index: 2, count: 3 },
          { effect: single },
          { effect: uber(), display: false },
        ]),
      ],
    });
    expect(layers.map((layer) => [layer.twoSided, layer.clamp, layer.maps.length])).toEqual([
      [true, true, 3],
      [false, true, 2],
    ]);
    expect(layers[0]).toMatchObject({ first: 2, count: 3 });
    expect(layers[1].transforms).toEqual([
      [0, 0, 1, 1],
      [0, 0, 1, 1],
      [1, 2, 3, 4],
    ]);
  });

  it('drops what is dark or flat at rest, without a word', () => {
    const dark = uber({ parameters: [{ name: 'FresnelFactors', value: [0.1, 0, 0, 0] }] });
    const { layers, flares, skipped } = effectDraws({
      class: 'EveChildContainer',
      objects: [
        meshNode([{ effect: dark }]),
        meshNode([{ effect: uber() }], { scaling: [1, 1, 0] }),
        meshNode([{ effect: uber() }], { display: false }),
        { class: 'EveChildQuad', brightness: 0, effect: { effectFilePath: `${FX}flarequad.fx` } },
      ],
    });
    expect([layers, flares, skipped]).toEqual([[], [], []]);
  });

  it('sizes a flare by its own scale and the mean scale above it', () => {
    const { flares } = effectDraws({
      class: 'EveChildContainer',
      scaling: [5, 5, 5],
      objects: [
        {
          class: 'EveChildContainer',
          scaling: [2, 2, 2],
          translation: [1, 0, 0],
          objects: [
            {
              class: 'EveChildQuad',
              scaling: [3, 4, 3],
              translation: [0, 1, 0],
              color: [0.2, 0.6, 0.8, 1],
              brightness: 0.5,
              effect: { effectFilePath: `${FX}flarequad.fx` },
            },
          ],
        },
      ],
    });
    expect(flares).toEqual([{ at: [1, 2, 0], size: [6, 8], light: [0.1, 0.3, 0.4] }]);
  });

  it('names what it cannot draw, once each', () => {
    const quad = (effectFilePath, over = {}) => ({
      class: 'EveChildQuad',
      effect: { effectFilePath },
      ...over,
    });
    const { layers, flares, skipped } = effectDraws({
      class: 'EveChildContainer',
      objects: [
        meshNode([{ effect: uber({ effectFilePath: 'res:/other.fx' }) }]),
        meshNode([{ effect: uber({ options: [['UBER_DEPTH', 'UBER_DEPTH_ON']] }) }]),
        meshNode([{ effect: uber({ resources: [] }) }]),
        meshNode([{ effect: uber({ resources: [] }) }]),
        meshNode([], { transformModifiers: [{ class: 'EveChildModifierHalo' }] }),
        { ...meshNode([]), mesh: { opaqueAreas: [{}] } },
        quad('res:/quad.fx'),
        quad(`${FX}flarequad.fx`, { rotation: [0, 0, HALF, HALF] }),
        { class: 'EveChildSmartLightSet', objects: [meshNode([{ effect: uber() }])] },
      ],
    });
    expect([layers, flares]).toEqual([[], []]);
    expect(skipped).toEqual([
      'the shader res:/other.fx',
      'the shader option UBER_DEPTH=UBER_DEPTH_ON',
      'a layer that names no texture',
      'the modifier EveChildModifierHalo',
      "a mesh's opaqueAreas",
      'the shader res:/quad.fx',
      'a turned flare',
      'a EveChildSmartLightSet',
    ]);
  });
});

const layer = (over = {}) => ({
  mesh: 'res:/geo.gr2',
  first: 1,
  count: 2,
  facing: true,
  twoSided: false,
  clamp: true,
  maps: ['res:/a.dds', 'res:/m.dds'],
  color: [0.2, 0.6, 0.7],
  fresnel: [0.1, 3, 0.5],
  transforms: [
    [0, 0, 1, 1],
    [0, 0, 1, 1],
    [0, 0, 1, 1],
  ],
  scrolls: [
    [0, -0.14, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  frame: [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 12, 4, 6, 1],
  ...over,
});
const GEOMETRY = new Map([
  [
    'res:/geo.gr2',
    {
      vertices: [{ position: [2, 4, 6], normal: [0, 1, 0], uv: [0.25, 0.75] }],
      indices: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      groups: [
        [0, 1],
        [1, 2],
        [3, 1],
      ],
    },
  ],
]);
const FILES = new Map([
  ['res:/a.dds', 'a.11'],
  ['res:/m.dds', 'm.22'],
]);

describe('effectEntry', () => {
  it('writes meshes, layers and flares in the hull space the client draws in', () => {
    const draws = {
      layers: [
        layer(),
        layer({ maps: ['res:/gone.dds', 'res:/m.dds'] }),
        layer({ mesh: 'res:/gone.gr2' }),
      ],
      flares: [{ at: [4, 4, 6], size: [1, 3], light: [0.1, 0.2, 0.3] }],
    };
    expect(effectTextures([draws])).toEqual(['res:/a.dds', 'res:/m.dds', 'res:/gone.dds']);
    expect(effectMeshes([draws])).toEqual(['res:/geo.gr2', 'res:/gone.gr2']);
    const { entry, lost } = effectEntry(draws, GEOMETRY, FILES, [2, 4, 6], 2);
    expect(lost).toBe(2);
    expect(entry).toEqual({
      meshes: [
        { vertices: [1, 2, 3, 0, 1, 0, 0.25, 0.75], indices: GEOMETRY.get('res:/geo.gr2').indices },
      ],
      layers: [
        {
          mesh: 0,
          first: 3,
          count: 9,
          facing: 1,
          twoSided: 0,
          clamp: 1,
          maps: ['a.11', 'm.22'],
          frame: [1, 0, 0, 0, 2, 0, 0, 0, 1, 5, 0, 0],
          color: [0.2, 0.6, 0.7],
          fresnel: [0.1, 3, 0.5],
          transforms: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
          scrolls: [0, -0.14, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        },
      ],
      flares: [[1, 0, 0, 0.5, 1.5, 0.1, 0.2, 0.3]],
    });
  });
});

describe('effectEntries', () => {
  it('keys the sets by hull and tells each faction which groups it shows', () => {
    const draws = { layers: [layer()], flares: [] };
    const lacking = { layers: [layer({ maps: ['res:/gone.dds'] })], flares: [] };
    const picked = {
      frigate: { centre: [0, 0, 0], size: 1, sets: [{ group: 'fx', draws }] },
      cruiser: { centre: [0, 0, 0], size: 1, sets: [{ group: 'primary', draws: lacking }] },
    };
    const { effects, problems } = effectEntries(
      picked,
      GEOMETRY,
      FILES,
      [
        ['frigate', 'base'],
        ['frigate', 'other'],
        ['cruiser', 'base'],
        ['shuttle', 'bare'],
      ],
      { base: ['primary', 'fx', 'unused'], other: ['primary'], bare: ['fx'] }
    );
    expect(Object.keys(effects.hulls)).toEqual(['frigate']);
    expect(effects.hulls.frigate[0]).toMatchObject({ group: 'fx', flares: [] });
    expect(effects.groups).toEqual({ base: ['fx'], other: [] });
    expect(problems).toEqual([
      'cruiser: 1 effect layers lack a mesh or a texture, so are not drawn',
    ]);
  });
});

describe('parseFactionGroups', () => {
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
  const table = (strings, encoding) => {
    const body = Buffer.from(strings.join('\0') + '\0', encoding);
    return Buffer.concat([u32(2 + body.length), u16(strings.length), body]);
  };
  const strings = [
    '',
    'EveSOFDataFactionVisibilityGroupSet',
    'visibilityGroups',
    'EveSOFDataGenericString',
    'str',
    'primary',
    'soctbase_fx',
  ];
  const group = (id, name) => Buffer.concat([u32(id), u32(6), u16(3), u16(4), u16(name)]);
  const file = (...body) =>
    Buffer.concat([
      u32(0xb1acf11e),
      u32(1),
      table(strings, 'latin1'),
      table([''], 'utf16le'),
      ...body,
    ]);

  it("reads the groups a faction shows, from the middle of the faction's file", () => {
    const groups = Buffer.concat([u16(1), u16(2), u32(2), group(8, 5), group(9, 6)]);
    const bytes = file(u32(77), u32(5), u32(7), u32(groups.length), groups, u32(0));
    expect(parseFactionGroups(bytes)).toEqual(['primary', 'soctbase_fx']);
    expect(parseFactionGroups(file(u32(0)))).toEqual([]);
  });
});

describe('readChildSets', () => {
  it('keeps the items a ship on its own is built with, in the primary group unless named', () => {
    const sets = readChildSets({
      childSets: [
        { items: [{ redFilePath: 'a.red' }, { redFilePath: 'b.red', buildFilter: 6 }] },
        { visibilityGroup: 'fx', items: [{ redFilePath: 'c.red', buildFilter: 0xffffffff }] },
        { items: [{ unreadable: true }] },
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
    ]);
    expect(readChildSets(undefined)).toEqual([]);
  });
});
