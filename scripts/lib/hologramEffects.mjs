import { MESH_AREAS, parseFirst } from './hologramEffectFile.mjs';
import { evaluate } from './hologramExpression.mjs';
import { round4, round5 } from './hologramSkins.mjs';

export const SHADERS = 'res:/graphics/effect/managed/space/specialfx/';
const UBER = `${SHADERS}ubershader.fx`;
const TWO_SIDED = `${SHADERS}ubershadertwosided.fx`;
export const FLARE = `${SHADERS}flarequad.fx`;
const FACING = 'EveChildModifierCameraOrientedRotationConstrained';
export const SMART_LIGHT_SET = 'EveChildSmartLightSet';
export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const DEFAULTS = {
  scaling: [1, 1, 1],
  translation: [0, 0, 0],
  rotation: [0, 0, 0, 1],
  color: [1, 1, 1, 1],
  value: [0, 0, 0, 0],
};
const UBER_DEFAULTS = {
  DiffuseColor: [0.8, 0.8, 0.8, 1],
  FresnelFactors: [1, 1, 0, 0],
  TextureScroll1: [0, 0, 0, 0],
  TextureScroll2: [0, 0, 0, 0],
  MaskScroll: [0, 0, 0, 0],
  TextureTransform1: [0, 0, 1, 1],
  TextureTransform2: [0, 0, 1, 1],
  MaskTransform: [0, 0, 1, 1],
};
export const DRAWN_OPTIONS = {
  VARIATION: ['REGULAR'],
  COLOR_TYPE: ['DEFAULT'],
  UBER_DEPTH: ['UBER_DEPTH_OFF'],
  DIFFUSE_MAP_COUNT: ['ONE', 'TWO'],
  MASK_TEXTURE_SAMPLING: ['WRAP', 'CLAMP'],
  MASK_TRANSFORM: ['OFF', 'ON'],
  BINDLESS: ['OFF', 'ON'],
};
const QUIET_ACTIONS = ['Tr2ActionPlaySound', 'Tr2ActionPlayMeshAnimation', 'Tr2ActionSetValue'];
const MAX_HOPS = 8;
const SAMPLES = 16;
const STEADY = 1e-3;
const MAX_PASSES = 16;
export const EFFECT_VERTEX_CAP = 4096;
const VERTEX_NUMBERS = 8;
const AT_REST = { ShipSpeed: () => 0, ShipMaxSpeed: () => 1 };
const EXPRESSION_NUMBERS = ['input1', 'input2', 'input3', 'input4'];
const TIME_PASSES = /^StateTime\(\)\s*>\s*[\d.]+$/;
const COMPARES = /^(\w+)\s*(==|!=)\s*(-?[\d.]+)$/;

function holds(condition, variables) {
  return condition.split('&&').every((raw) => {
    const term = raw.trim();
    if (TIME_PASSES.test(term)) return true;
    const match = COMPARES.exec(term);
    if (!match) return false;
    const same = (variables[match[1]] ?? 0) === Number(match[3]);
    return match[2] === '==' ? same : !same;
  });
}

function standing(value, variables) {
  try {
    return evaluate(value, { variables, functions: AT_REST });
  } catch {
    throw new Error(`a controller drives it by ${value}`);
  }
}

export function restActions(controller) {
  const variables = Object.fromEntries(
    (controller.variables ?? []).map((variable) => [variable.name, variable.defaultValue ?? 0])
  );
  return (controller.stateMachines ?? []).flatMap((machine) => {
    let state = machine.startState ?? machine.states?.[0];
    for (let hop = 0; state && hop < MAX_HOPS; hop++) {
      const taken = (state.transitions ?? []).find((transition) =>
        holds(transition.condition ?? '', variables)
      );
      const next = taken && machine.states.find((other) => other.name === taken.name);
      if (!next) break;
      state = next;
    }
    return (state?.actions ?? []).map((action) => ({ action, variables }));
  });
}

function hermite(from, to, length, along) {
  const [a, b] = [from.rightTangent * length, to.leftTangent * length];
  const [square, cube] = [along * along, along * along * along];
  return (
    (2 * cube - 3 * square + 1) * from.value +
    (cube - 2 * square + along) * a +
    (3 * square - 2 * cube) * to.value +
    (cube - square) * b
  );
}

export function scalarAt(curve, time) {
  const keys = curve?.keys ?? [];
  if (keys.length === 0) return 0;
  const at = time / (curve.timeScale ?? 1) - (curve.timeOffset ?? 0);
  if (at <= keys[0].time) return keys[0].value;
  if (at >= keys.at(-1).time) return keys.at(-1).value;
  const next = keys.findIndex((key) => key.time > at);
  const [from, to] = [keys[next - 1], keys[next]];
  const length = to.time - from.time;
  const along = (at - from.time) / length;
  if (from.interpolation === 0) return from.value;
  if (from.interpolation === 1) return from.value + (to.value - from.value) * along;
  return hermite(from, to, length, along);
}

export function curveValue(curve, time) {
  if (curve.class === 'Tr2CurveScalar') return scalarAt(curve, time);
  if (curve.class === 'Tr2CurveVector3')
    return [curve.x, curve.y, curve.z].map((axis) => scalarAt(axis, time));
  if (curve.class === 'Tr2CurveColor' && !curve.srgbOutput)
    return [curve.r, curve.g, curve.b, curve.a].map((channel) => scalarAt(channel, time));
  if (curve.class === 'TriPerlinCurve') return (curve.offset ?? 0) + (curve.scale ?? 1) / 2;
  if (curve.class === 'Tr2CurveScalarExpression') return expressionAt(curve, time);
  throw new Error(`a curve of the kind ${curve.class} is not read`);
}

function expressionAt(curve, time) {
  const input = (index) => {
    const source = curve.inputs?.[index];
    if (!source) throw new Error(`an expression that lacks its input ${index}`);
    return curveValue(source, time);
  };
  const variables = { time };
  for (const name of EXPRESSION_NUMBERS) variables[name] = curve[name] ?? 0;
  return evaluate(curve.expression ?? '', { variables, functions: { input } });
}

function lastKey(curve) {
  const channels = curve.keys ? [curve] : [curve.x, curve.y, curve.z, curve.r, curve.g, curve.b];
  return Math.max(0, ...channels.flatMap((channel) => channel?.keys?.at(-1)?.time ?? []));
}

function assertSteady(curve, from, to) {
  const first = [curveValue(curve, from)].flat();
  for (let sample = 1; sample <= SAMPLES; sample++) {
    const value = [curveValue(curve, from + ((to - from) * sample) / SAMPLES)].flat();
    if (value.some((part, i) => Math.abs(part - first[i]) > STEADY))
      throw new Error(`its curve ${curve.name} moves while the ship is at rest`);
  }
}

export function write(target, path, value, scale, offset) {
  const [name, part] = path.split('.');
  const axis = part ? 'xyzw'.indexOf(part) : -1;
  const before = target[name];
  if (axis >= 0) {
    target[name] = [...(before ?? DEFAULTS[name])];
    target[name][axis] = value * scale + offset[0];
  } else if (Array.isArray(value)) {
    const old = before ?? DEFAULTS[name] ?? value;
    target[name] = old.map((kept, i) => (i < value.length ? value[i] * scale + offset[i] : kept));
  } else target[name] = value * scale + offset[0];
  return [target[name]].flat().some((part, i) => part !== [before].flat()[i]);
}

export function everyNode(root, childrenOf = (node) => node.objects ?? []) {
  const nodes = [];
  const visit = (node) => {
    nodes.push(node);
    childrenOf(node).forEach(visit);
  };
  visit(root);
  return nodes;
}

export function playedRange(set, plays) {
  const whole = [0, Math.max(0, ...(set.curves ?? []).map(lastKey))];
  const ranges = plays
    .filter((play) => play.curveSetName === set.name)
    .map((play) => {
      if (!play.rangeName) return whole;
      const range = (set.ranges ?? []).find((other) => other.name === play.rangeName);
      return range && [range.startTime ?? 0, range.endTime ?? 0];
    })
    .filter(Boolean);
  if (set.playOnLoad !== false) ranges.push(whole);
  return ranges[0] ?? null;
}

export function restEffect(root, played = []) {
  const nodes = everyNode(root);
  const steps = [];
  const plays = [...played];
  for (const controller of nodes.flatMap((node) => node.controllers ?? [])) {
    for (const { action, variables } of restActions(controller)) {
      if (action.class === 'Tr2ActionPlayCurveSet') plays.push(action);
      else if (action.class === 'Tr2ActionAnimateCurveSet') {
        if (action.curveSet)
          steps.push({ set: action.curveSet, time: standing(action.value, variables) });
      } else if (!QUIET_ACTIONS.includes(action.class))
        throw new Error(`a controller's ${action.class} is not read`);
    }
  }
  let flickers = 0;
  for (const set of nodes.flatMap((node) => node.curveSets ?? [])) {
    const range = playedRange(set, plays);
    if (!range) continue;
    const [from, to] = range;
    const sources = new Set((set.bindings ?? []).map((binding) => binding.sourceObject));
    for (const curve of sources) {
      if (!curve) continue;
      if (curve.class === 'TriPerlinCurve') flickers += 1;
      assertSteady(curve, from, to);
    }
    steps.push({ set, time: from });
  }
  const bound = steps.flatMap(({ set, time }) =>
    (set.bindings ?? [])
      .filter((binding) => binding.sourceObject && binding.destinationObject)
      .map((binding) => ({ binding, time }))
  );
  const settle = () =>
    bound.filter(({ binding, time }) =>
      write(
        binding.destinationObject,
        binding.destinationAttribute ?? '',
        curveValue(binding.sourceObject, time),
        binding.scale ?? 1,
        binding.offset ?? [0, 0, 0, 0]
      )
    ).length;
  let pass = 0;
  while (settle() > 0) {
    pass += 1;
    if (pass === MAX_PASSES) throw new Error('its bindings never settle');
  }
  return { flickers };
}

export function compose(scaling = DEFAULTS.scaling, rotation = DEFAULTS.rotation, translation) {
  const [x, y, z, w] = rotation;
  const turn = [
    [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
    [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
    [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
  ];
  return [
    ...turn.flatMap((row, axis) => [...row.map((value) => value * scaling[axis]), 0]),
    ...(translation ?? DEFAULTS.translation),
    1,
  ];
}

export function multiply(a, b) {
  return Array.from({ length: 16 }, (_, i) => {
    const [row, column] = [Math.floor(i / 4), i % 4];
    return [0, 1, 2, 3].reduce((sum, k) => sum + a[row * 4 + k] * b[k * 4 + column], 0);
  });
}

export const rowOf = (matrix, row) => matrix.slice(row * 4, row * 4 + 3);
export const lengthOf = (vector) => Math.hypot(...vector);

export const reachOf = (matrix) =>
  (lengthOf(rowOf(matrix, 0)) + lengthOf(rowOf(matrix, 1)) + lengthOf(rowOf(matrix, 2))) / 3;

function volume(matrix) {
  const [a, b, c] = [0, 1, 2].map((row) => rowOf(matrix, row));
  return (
    a[0] * (b[1] * c[2] - b[2] * c[1]) -
    a[1] * (b[0] * c[2] - b[2] * c[0]) +
    a[2] * (b[0] * c[1] - b[1] * c[0])
  );
}

export function uberLayer(area, effect, drawn = DRAWN_OPTIONS) {
  const options = Object.fromEntries(effect.options ?? []);
  for (const [option, value] of Object.entries(options)) {
    if (!drawn[option]?.includes(value)) throw new Error(`the shader option ${option}=${value}`);
  }
  const values = {
    ...UBER_DEFAULTS,
    ...Object.fromEntries((effect.constParameters ?? []).map(({ name, value }) => [name, value])),
    ...Object.fromEntries((effect.parameters ?? []).map(({ name, value }) => [name, value])),
  };
  const maps = Object.fromEntries(
    (effect.resources ?? []).map(({ name, resourcePath }) => [name, resourcePath])
  );
  const twoSided = effect.effectFilePath === TWO_SIDED;
  const single = !twoSided && options.DIFFUSE_MAP_COUNT === 'ONE';
  const wanted = single ? ['DiffuseMap1', 'MaskMap'] : ['DiffuseMap1', 'DiffuseMap2', 'MaskMap'];
  if (!wanted.every((name) => maps[name])) throw new Error('a layer that names no texture');
  const moved = !twoSided && options.MASK_TRANSFORM === 'ON';
  return {
    first: area.index ?? 0,
    count: area.count ?? 1,
    twoSided,
    clamp: twoSided || options.MASK_TEXTURE_SAMPLING === 'CLAMP',
    maps: wanted.map((name) => maps[name]),
    color: values.DiffuseColor.slice(0, 3),
    fresnel: values.FresnelFactors.slice(0, 3),
    transforms: [
      values.TextureTransform1,
      single ? UBER_DEFAULTS.TextureTransform2 : values.TextureTransform2,
      moved ? values.MaskTransform : UBER_DEFAULTS.MaskTransform,
    ],
    scrolls: [
      values.TextureScroll1,
      single ? UBER_DEFAULTS.TextureScroll2 : values.TextureScroll2,
      moved ? values.MaskScroll : UBER_DEFAULTS.MaskScroll,
    ],
  };
}

const OTHER_AREAS = MESH_AREAS.filter((list) => list !== 'additiveAreas');

function meshLayers(mesh, skipped) {
  if (mesh.display === false) return [];
  const other = OTHER_AREAS.find((list) => (mesh[list] ?? []).length > 0);
  if (other) skipped.push(`a mesh's ${other}`);
  return (mesh.additiveAreas ?? []).flatMap((area) => {
    if (area.display === false) return [];
    const path = area.effect?.effectFilePath;
    try {
      if (path !== UBER && path !== TWO_SIDED) throw new Error(`the shader ${path}`);
      if (area.reversed) throw new Error('a mesh area drawn inside out');
      const layer = uberLayer(area, area.effect);
      return layer.fresnel[1] === 0 ? [] : [{ ...layer, mesh: mesh.geometryResPath }];
    } catch (error) {
      skipped.push(error.message);
      return [];
    }
  });
}

export function effectDraws(root, placement = {}) {
  const layers = [];
  const flares = [];
  const skipped = [];
  let lights = 0;
  const placed = {
    ...root,
    scaling: placement.scaling,
    rotation: placement.rotation,
    translation: placement.translation,
    useSRT: true,
  };
  const walk = (node, parent) => {
    if (node.display === false) return;
    const local =
      node.useSRT === false
        ? (node.localTransform ?? IDENTITY)
        : compose(node.scaling, node.rotation, node.translation);
    const world = multiply(local, parent);
    const modifiers = (node.transformModifiers ?? []).map((modifier) => modifier.class);
    const unread = modifiers.find((name) => name !== FACING);
    if (unread || (modifiers.length > 0 && node.class !== 'EveChildMesh')) {
      skipped.push(`the modifier ${unread ?? FACING}`);
      return;
    }
    lights += (node.lights ?? []).length;
    if (node.class === 'EveChildMesh') {
      for (const layer of meshLayers(node.mesh ?? {}, skipped)) {
        if (volume(world) !== 0)
          layers.push({ ...layer, facing: modifiers.length > 0, frame: world });
      }
    } else if (node.class === 'EveChildQuad') {
      if (node.effect?.effectFilePath !== FLARE) {
        skipped.push(`the shader ${node.effect?.effectFilePath}`);
        return;
      }
      const brightness = node.brightness ?? 1;
      const [across, up] = [rowOf(local, 0), rowOf(local, 1)];
      if (across[1] || across[2] || up[0] || up[2]) {
        skipped.push('a turned flare');
        return;
      }
      const reach = reachOf(parent);
      if (brightness === 0 || across[0] * up[1] * reach === 0) return;
      flares.push({
        at: rowOf(world, 3),
        size: [across[0] * reach, up[1] * reach],
        light: (node.color ?? DEFAULTS.color).slice(0, 3).map((value) => value * brightness),
      });
    } else if (node.class !== 'EveChildContainer') {
      if (node.class !== SMART_LIGHT_SET) skipped.push(`a ${node.class}`);
      return;
    }
    for (const child of node.objects ?? []) walk(child, world);
  };
  walk(placed, IDENTITY);
  return { layers, flares, skipped: [...new Set(skipped)], lights };
}

export function effectTextures(draws) {
  return [...new Set(draws.flatMap(({ layers }) => layers.flatMap((layer) => layer.maps)))];
}

export function effectMeshes(draws) {
  return [...new Set(draws.flatMap(({ layers }) => layers.map((layer) => layer.mesh)))];
}

export function effectEntry(draws, meshes, files, centre, size) {
  const paths = effectMeshes([draws]).filter((path) => meshes.has(path));
  const kept = draws.layers.filter(
    (layer) => meshes.has(layer.mesh) && layer.maps.every((map) => files.has(map))
  );
  const used = paths.filter((path) => kept.some((layer) => layer.mesh === path));
  return {
    lost: draws.layers.length - kept.length,
    entry: {
      meshes: used.map((path) => {
        const { vertices, indices } = meshes.get(path);
        return {
          vertices: vertices.flatMap(({ position, normal, uv }) => [
            ...position.map((value) => round5(value / size)),
            ...normal.map(round4),
            ...uv.map(round5),
          ]),
          indices,
        };
      }),
      layers: kept.map((layer) => {
        const groups = meshes.get(layer.mesh).groups.slice(layer.first, layer.first + layer.count);
        return {
          mesh: used.indexOf(layer.mesh),
          first: (groups[0]?.[0] ?? 0) * 3,
          count: groups.reduce((sum, [, triangles]) => sum + triangles, 0) * 3,
          facing: layer.facing ? 1 : 0,
          twoSided: layer.twoSided ? 1 : 0,
          clamp: layer.clamp ? 1 : 0,
          maps: layer.maps.map((map) => files.get(map)),
          frame: [
            ...[0, 1, 2].flatMap((row) => rowOf(layer.frame, row)).map(round5),
            ...rowOf(layer.frame, 3).map((value, axis) => round5((value - centre[axis]) / size)),
          ],
          color: layer.color.map(round4),
          fresnel: layer.fresnel.map(round4),
          transforms: layer.transforms.flat().map(round4),
          scrolls: layer.scrolls.flat().map(round4),
        };
      }),
      flares: draws.flares.map(({ at, size: [width, height], light }) => [
        ...at.map((value, axis) => round5((value - centre[axis]) / size)),
        round5(width / size),
        round5(height / size),
        ...light.map(round4),
      ]),
    },
  };
}

const FACTION_GROUPS = {
  EveSOFDataFactionVisibilityGroupSet: { visibilityGroups: 'list' },
  EveSOFDataGenericString: { str: 'string' },
};

export function parseFactionGroups(bytes) {
  const set = parseFirst(bytes, 'EveSOFDataFactionVisibilityGroupSet', FACTION_GROUPS);
  return (set?.visibilityGroups ?? []).flatMap((group) => group?.str ?? []);
}

export const entryVertices = (entry) =>
  entry.meshes.reduce((sum, mesh) => sum + mesh.vertices.length, 0) / VERTEX_NUMBERS;

export function effectEntries(picked, meshes, files, types, factionGroups) {
  const hulls = {};
  const carriedBy = {};
  const problems = [];
  for (const [hull, { centre, size, sets }] of Object.entries(picked)) {
    let carried = 0;
    const entries = sets
      .map(({ group, draws }) => {
        const { entry, lost } = effectEntry(draws, meshes, files, centre, size);
        if (lost > 0)
          problems.push(
            `${hull}: ${lost} effect layers lack a mesh or a texture, so are not drawn`
          );
        const vertices = entryVertices(entry);
        if (carried + vertices > EFFECT_VERTEX_CAP) {
          problems.push(
            `${hull}: an effect set of ${vertices} vertices is left out, past the ${EFFECT_VERTEX_CAP} a hull may carry`
          );
          return { group, layers: [], flares: [] };
        }
        carried += vertices;
        return { group, ...entry };
      })
      .filter((entry) => entry.layers.length + entry.flares.length > 0);
    if (entries.length > 0) hulls[hull] = entries;
    carriedBy[hull] = carried;
  }
  const groups = {};
  for (const [hull, faction] of types) {
    if (!hulls[hull] || groups[faction]) continue;
    groups[faction] = (factionGroups[faction] ?? []).filter((group) =>
      Object.values(hulls).some((sets) => sets.some((set) => set.group === group))
    );
  }
  return { effects: { hulls, groups }, carried: carriedBy, problems };
}

export const listed = (names) => `${names.length} hulls (${names.slice(0, 3).join(', ')})`;

export async function pickEffects({ reader, picks, types, factionGroups, pointLit = [] }) {
  const picked = {};
  const left = new Map();
  const refused = new Map();
  const note = (notes, what, hull) => notes.set(what, (notes.get(what) ?? new Set()).add(hull));
  for (const [hull, { sets, controllers, centre, size }] of Object.entries(picks)) {
    const groups = new Set(
      types.filter(([name]) => name === hull).flatMap(([, faction]) => factionGroups[faction] ?? [])
    );
    for (const set of sets) {
      if (!groups.has(set.visibilityGroup)) continue;
      if (set.unreadable) {
        note(refused, 'a child set could not be read', hull);
        continue;
      }
      for (const item of set.items) {
        try {
          const draws = await reader.draws(controllers, item);
          for (const part of draws.skipped) note(left, part, hull);
          if (draws.lights > 0 && !pointLit.includes(hull))
            note(left, 'the light they cast on the hull', hull);
          if (draws.flickers > 0) note(left, 'their flicker, held at its middle value', hull);
          if (draws.layers.length + draws.flares.length === 0) continue;
          picked[hull] ??= { centre, size, sets: [] };
          picked[hull].sets.push({ group: set.visibilityGroup, draws });
        } catch (error) {
          note(refused, error.message, hull);
        }
      }
    }
  }
  const lines = (notes, drawn, word) =>
    [...notes].flatMap(([what, hulls]) => {
      const names = [...hulls].filter((hull) => Boolean(picked[hull]) === drawn);
      return names.length > 0 ? [word(listed(names), what)] : [];
    });
  const undrawn = (hulls, reason) => `effects not drawn on ${hulls}: ${reason}`;
  return {
    picked,
    problems: [
      ...lines(left, true, (hulls, part) => `effects drawn without ${part} on ${hulls}`),
      ...lines(refused, true, (hulls, reason) => `effects drawn in part on ${hulls}: ${reason}`),
      ...lines(left, false, undrawn),
      ...lines(refused, false, undrawn),
    ],
  };
}
