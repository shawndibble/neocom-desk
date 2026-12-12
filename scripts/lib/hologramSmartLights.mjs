import {
  compose,
  DRAWN_OPTIONS,
  EFFECT_VERTEX_CAP,
  effectEntry,
  entryVertices,
  everyNode,
  FLARE,
  IDENTITY,
  lengthOf,
  listed,
  multiply,
  rowOf,
  SHADERS,
  SMART_LIGHT_SET,
  uberLayer,
} from './hologramEffects.mjs';
import { evaluate } from './hologramExpression.mjs';
import { boned } from './hologramPointLights.mjs';
import { COLOR_TYPE_NAMES, round4 } from './hologramSkins.mjs';
import { unit } from './hologramSpins.mjs';

export const SMART_FLARE_CAP = 96;
export const SMART_BEAM_CAP = 24;
export const WIDEST_FLARE = 0.75;
const BEAM_SHADER = `${SHADERS}ubershaderinstanced.fx`;
const BEAM_OPTIONS = { ...DRAWN_OPTIONS, UBER_DEPTH: ['UBER_DEPTH_OFF', 'UBER_DEPTH_ON'] };
const TURNS_TO_EYE = 2;
const WHITE = [1, 1, 1, 1];
const UNIT = [1, 1, 1];
const ORIGIN = [0, 0, 0];
const LUMA = [0.299, 0.587, 0.114];
const SHARE = 'EveSmartLightColorShareGroup';
const QUAD = 'EveSmartLightQuad';
const BEAM = 'EveSmartLightMesh';
const LAMPS = ['EveSmartLightPointLight', 'EveSmartLightSpotLight'];
const COLOR = 'EveSmartLightAttributeModifierColor';
const NOISE = 'EveSmartLightAttributeModifierNoise';
const LISTENER = 'EveSmartLightAttributeModifierControllerVariableListener';
const FORMULA = 'EveSmartLightAttributeModifierExpressionBucket';
const CAMERA = 'EveSmartLightAttributeModifierCameraDependency';
const PARENT_LOCATORS = 'EveDistributionPlacementGeneratorParentLocators';
const OWN_LOCATORS = 'EveDistributionPlacementGeneratorLocators';
const BURST = 'EveDistributionSpawnerBurst';
const IN_SPACE = { isDocked: 0, IsWarping: 0 };
const REST = {
  variables: { shipSpeed: 0, shipMaxSpeed: 1, time: 0 },
  functions: { min: Math.min, max: Math.max, abs: Math.abs },
};

const moved = (offset, frame) => rowOf(multiply(compose(UNIT, undefined, offset), frame), 3);
const dark = (color) => Math.max(...color) <= 0;
const clamped = (value) => Math.min(1, Math.max(0, value));
const unseen = () => new Error('a light that changes with the view in a way that is not drawn');

function heard(listener) {
  const name = listener.variableName ?? '';
  if (!Object.hasOwn(IN_SPACE, name)) throw new Error(`a light that follows ${name || 'nothing'}`);
  return listener.invertReceivedValue ? IN_SPACE[name] < 1 : IN_SPACE[name] > 0;
}

function colorOf(own, useFaction, index, colors) {
  const name = COLOR_TYPE_NAMES[index ?? 0];
  if (!useFaction || name === undefined) return (own ?? WHITE).slice(0, 3);
  if (!colors[name])
    throw new Error(`a light of the faction colour ${name}, which the faction lacks`);
  return colors[name];
}

function levelOf(modifier) {
  if (modifier.activationOverLifetime) throw new Error('a light that changes over its life');
  const on = modifier.class === LISTENER ? heard(modifier) : modifier.active !== false;
  if (!on) return 0;
  if (modifier.class !== FORMULA) return modifier.attributeMultiplier ?? 1;
  if ((modifier.expressionInputs ?? []).length > 0) throw new Error('a light steered by a curve');
  return evaluate(modifier.expression ?? '0', REST);
}

function tinted(color, modifier, strength, colors) {
  if (strength <= 0) return color;
  const toward = colorOf(
    modifier.blendColor,
    modifier.useFactionColor,
    modifier.factionColor,
    colors
  );
  const blend = strength * (modifier.blendValue ?? 1);
  const thin = Math.max(0, 1 + strength * ((modifier.saturationMultiplier ?? 1) - 1));
  const gain = 1 + strength * ((modifier.brightnessMultiplier ?? 1) - 1);
  const mixed = color.map((value, i) => value + (toward[i] - value) * blend);
  const grey = mixed.reduce((sum, value, i) => sum + value * LUMA[i], 0);
  return mixed.map((value) => clamped((grey + (value - grey) * thin) * gain));
}

function viewFade(modifier, strength, colors) {
  const plain =
    !modifier.useCameraDistance &&
    !modifier.useCameraLookAt &&
    modifier.useCameraPlacement &&
    !modifier.overwritePosition &&
    !modifier.overwriteObjectDirection &&
    (modifier.minimumActivation ?? 0) === 0 &&
    (modifier.maximumActivation ?? 1) === 1 &&
    (modifier.placementIntensity ?? 1) === 1;
  const inner = (modifier.attributeModifiers ?? []).filter(
    (child) => child.class !== NOISE || (child.noiseAmplitude ?? 0) !== 0
  );
  const [fade] = inner;
  const depth = strength * levelOf(modifier);
  if (depth <= 0) return null;
  if (!plain || inner.length !== 1 || fade.class !== COLOR) throw unseen();
  const reach = clamped(depth * levelOf(fade));
  if (reach <= 0) return null;
  if ((fade.brightnessMultiplier ?? 1) !== 0 || (fade.saturationMultiplier ?? 1) !== 1)
    throw unseen();
  return {
    toward: colorOf(fade.blendColor, fade.useFactionColor, fade.factionColor, colors),
    blend: clamped(reach * (fade.blendValue ?? 1)),
    reach,
    facing: modifier.inversePlacementFormula === true,
  };
}

function settled(color, modifiers, colors, strength = 1) {
  let now = color;
  let fade = null;
  for (const modifier of modifiers ?? []) {
    if (modifier.unread) throw new Error('a light with a part that is not read');
    if (modifier.class === COLOR) now = tinted(now, modifier, strength * levelOf(modifier), colors);
    else if (modifier.class === NOISE) {
      if ((modifier.noiseAmplitude ?? 0) * strength * levelOf(modifier) > 0)
        throw new Error('a light that flickers');
    } else if (modifier.class === CAMERA) {
      const found = viewFade(modifier, strength, colors);
      if (found && fade) throw unseen();
      fade = found ?? fade;
    } else {
      const inner = settled(now, modifier.attributeModifiers, colors, strength * levelOf(modifier));
      if (inner.fade && fade) throw unseen();
      now = inner.color;
      fade = inner.fade ?? fade;
    }
  }
  return { color: now, fade };
}

function placements(set, locatorSets, frame) {
  const method = set.distribution;
  if (!method || method.unread) throw new Error('a light set placed in a way that is not read');
  if ([...(method.spawnModifiers ?? []), ...(method.lifetimeModifiers ?? [])].length > 0)
    throw new Error('a light set whose lights come and go');
  if ((method.spawnTriggers ?? []).some((trigger) => trigger?.class !== BURST))
    throw new Error('a light set whose lights come and go');
  const found = (method.placementGenerators ?? []).flatMap((source) => {
    if (source?.class === OWN_LOCATORS) return source.locators ?? [];
    if (source?.class !== PARENT_LOCATORS)
      throw new Error('a light set placed in a way that is not read');
    return locatorSets
      .filter((locators) => locators.name === source.locatorSetName)
      .flatMap((locators) => locators.locators);
  });
  const still = found.filter((place) => !boned(place.boneIndex));
  return {
    onBones: found.length - still.length,
    places: still.map((place) => ({
      scale: place.scaling ?? UNIT,
      turned: multiply(compose(UNIT, place.rotation, place.position ?? ORIGIN), frame),
    })),
  };
}

function flareOf(quad, color, fade, place) {
  const [width, height] = [0, 1].map(
    (axis) =>
      (quad.staticQuadScale?.[axis] ?? 1) * place.scale[axis] * lengthOf(rowOf(place.turned, axis))
  );
  const brightness = quad.brightness ?? 1;
  return {
    at: moved(quad.staticOffsetTranslation ?? ORIGIN, place.turned),
    size: [width, height],
    light: color.map((value) => value * brightness),
    aim: unit(rowOf(place.turned, 1)),
    fade: fade && { ...fade, toward: fade.toward.map((value) => value * brightness) },
  };
}

function beamOf(group, color, place) {
  const mesh = group.mesh;
  const [area, ...more] = mesh?.additiveAreas ?? [];
  if (!area || more.length > 0 || area.effect?.effectFilePath !== BEAM_SHADER)
    throw new Error('a light beam drawn by a shader that is not read');
  if (group.rotationConstraint !== TURNS_TO_EYE || group.shaderParamColorName !== 'DiffuseColor')
    throw new Error('a light beam that does not turn to the eye');
  const scale = (group.staticOffsetScale ?? UNIT).map((value, axis) => value * place.scale[axis]);
  const local = compose(scale, group.staticOffsetRotation, group.staticOffsetTranslation);
  return {
    ...uberLayer(area, area.effect, BEAM_OPTIONS),
    mesh: mesh.geometryResPath,
    color,
    facing: true,
    frame: multiply(local, place.turned),
  };
}

function drawnGroups(groups, shared, colors, out, places) {
  for (const group of groups ?? []) {
    if (!group || group.display === false) continue;
    try {
      if (group.unread) throw new Error('a light of a kind that is not read');
      const own = shared && !group.useFactionColor ? shared : group.customColor;
      const base = colorOf(own, group.useFactionColor, group.factionColor, colors);
      const { color, fade } = settled(base, group.attributeModifiers, colors);
      if (group.class === SHARE) {
        if (fade) throw unseen();
        drawnGroups(group.lightGroups, color, colors, out, places);
      } else if (LAMPS.includes(group.class)) {
        if (!dark(color)) out.lamps += places.length;
      } else if (group.class === QUAD) {
        if (group.effect?.effectFilePath !== FLARE || group.softQuad)
          throw new Error('a flare drawn by a shader that is not read');
        if (!dark(color) && (group.brightness ?? 1) > 0)
          out.flares.push(...places.map((place) => flareOf(group, color, fade, place)));
      } else if (group.class === BEAM) {
        if (fade) throw unseen();
        if (!dark(color)) out.beams.push(...places.map((place) => beamOf(group, color, place)));
      } else throw new Error(`a light of the kind ${group.class}`);
    } catch (error) {
      out.skipped.add(error.message);
    }
  }
}

const partsOf = (root) => everyNode(root, (node) => (node.objects ?? []).filter(Boolean));
const modifiersOf = (group) =>
  everyNode(group, (node) =>
    [...(node.lightGroups ?? []), ...(node.attributeModifiers ?? [])].filter(Boolean)
  );

function steeredParts(root) {
  const sets = partsOf(root)
    .flatMap((node) => node.curveSets ?? [])
    .filter(Boolean);
  const bindings = sets.flatMap((set) => set.bindings ?? []).filter(Boolean);
  return {
    blind: sets.some((set) => set.unread) || bindings.some((binding) => binding.unread),
    steered: new Set(bindings.map((binding) => binding.destinationObject)),
  };
}

export function restSmartLights(root, placement = {}, locatorSets = [], colors = {}) {
  const out = { flares: [], beams: [], lamps: 0, skipped: new Set() };
  const { blind, steered } = steeredParts(root);
  const placed = {
    ...root,
    scaling: placement.scaling,
    rotation: placement.rotation,
    translation: placement.translation,
    useSRT: true,
  };
  const walk = (node, parent) => {
    if (node.display === false || node.unread) return;
    const local =
      node.useSRT === false
        ? (node.localTransform ?? IDENTITY)
        : compose(node.scaling, node.rotation, node.translation);
    const frame = multiply(local, parent);
    if (node.class === SMART_LIGHT_SET) {
      try {
        if ((node.transformModifiers ?? []).length > 0)
          throw new Error('a light set on a part that turns');
        if (
          blind ||
          modifiersOf({ lightGroups: node.lightGroups }).some((part) => steered.has(part))
        )
          throw new Error('a light set driven by a curve');
        const { places, onBones } = placements(node, locatorSets, frame);
        if (onBones > 0) out.skipped.add('the lights on a bone');
        if (places.length > 0) drawnGroups(node.lightGroups, null, colors, out, places);
      } catch (error) {
        out.skipped.add(error.message);
      }
      return;
    }
    if ((node.transformModifiers ?? []).length > 0) return;
    for (const child of node.objects ?? []) if (child) walk(child, frame);
  };
  walk(placed, IDENTITY);
  return { ...out, skipped: [...out.skipped] };
}

const brightest = (flare) => Math.max(...flare.light) * flare.size[0] * flare.size[1];
const longest = (beam) => lengthOf(rowOf(beam.frame, 1));

function flareRow(row, { aim, fade }) {
  if (!fade) return [...row, 0, 0, 0, 0, 0, 0, 0, 0];
  return [
    ...row,
    ...aim.map(round4),
    round4(fade.facing ? fade.reach : -fade.reach),
    ...fade.toward.map(round4),
    round4(fade.blend),
  ];
}

export function smartLightEntry(found, meshes, files, centre, size, room = EFFECT_VERTEX_CAP) {
  const flares = found.flares
    .toSorted((a, b) => brightest(b) - brightest(a))
    .slice(0, SMART_FLARE_CAP);
  const capped = found.beams.toSorted((a, b) => longest(b) - longest(a)).slice(0, SMART_BEAM_CAP);
  let beams = capped;
  const made = () => effectEntry({ layers: beams, flares }, meshes, files, centre, size);
  let { entry, lost } = made();
  while (beams.length > 0 && entryVertices(entry) > room) {
    beams = beams.slice(0, -1);
    ({ entry } = made());
  }
  return {
    lost: beams.length === capped.length ? lost : 0,
    crowded: capped.length - beams.length,
    dropped: found.flares.length - flares.length + found.beams.length - capped.length,
    entry: { ...entry, flares: entry.flares.map((row, i) => flareRow(row, flares[i])) },
  };
}

export async function pickSmartLights({ reader, picks, types, factionGroups, factionColors }) {
  const picked = {};
  const left = new Map();
  const refused = new Map();
  const wide = { flares: 0, hulls: new Set() };
  const note = (what, hull, notes = left) =>
    notes.set(what, (notes.get(what) ?? new Set()).add(hull));
  for (const [hull, { sets, locatorSets, centre, size }] of Object.entries(picks)) {
    const factions = new Set(types.filter(([name]) => name === hull).map(([, faction]) => faction));
    for (const faction of factions) {
      const colors = factionColors[faction];
      const groups = factionGroups[faction] ?? [];
      const found = { flares: [], beams: [], lamps: 0 };
      for (const set of sets) {
        if (!groups.includes(set.visibilityGroup)) continue;
        if (set.unreadable) {
          note('a child set could not be read', hull, refused);
          continue;
        }
        for (const item of set.items) {
          try {
            const part = await reader.smartLights(item, locatorSets, colors ?? {});
            const drawn = part.flares.length + part.beams.length + part.lamps;
            if (drawn > 0 && !colors) throw new Error(`the faction ${faction} has no colours`);
            found.flares.push(...part.flares);
            found.beams.push(...part.beams);
            found.lamps += part.lamps;
            for (const reason of part.skipped) note(reason, hull);
          } catch (error) {
            note(error.message, hull, refused);
          }
        }
      }
      const fitting = found.flares.filter(
        (flare) => Math.max(...flare.size) <= WIDEST_FLARE * size
      );
      if (fitting.length < found.flares.length) {
        wide.flares += found.flares.length - fitting.length;
        wide.hulls.add(hull);
        found.flares = fitting;
      }
      if (found.lamps > 0) note('the light they cast on the hull', hull);
      if (found.flares.length + found.beams.length > 0)
        (picked[hull] ??= { centre, size, factions: {} }).factions[faction] = found;
    }
  }
  const lines = (notes, word) => [...notes].map(([what, names]) => word(listed([...names]), what));
  return {
    picked,
    problems: [
      ...lines(left, (hulls, what) => `smart lights drawn without ${what} on ${hulls}`),
      ...(wide.flares > 0
        ? [
            `smart lights drawn without ${wide.flares} flares wider than ${WIDEST_FLARE} of the hull on ${listed([...wide.hulls])}`,
          ]
        : []),
      ...lines(refused, (hulls, why) => `smart lights not drawn on ${hulls}: ${why}`),
    ],
  };
}

export function smartLightMeshes(picked) {
  const beams = Object.values(picked).flatMap((pick) =>
    Object.values(pick.factions).flatMap((found) => found.beams)
  );
  return {
    meshes: [...new Set(beams.map((beam) => beam.mesh))],
    textures: [...new Set(beams.flatMap((beam) => beam.maps))],
  };
}

export function smartLightEntries(picked, meshes, files, carried = {}) {
  const smartLights = {};
  const problems = [];
  for (const [hull, { centre, size, factions }] of Object.entries(picked)) {
    const room = EFFECT_VERTEX_CAP - (carried[hull] ?? 0);
    for (const [faction, found] of Object.entries(factions)) {
      const made = smartLightEntry(found, meshes, files, centre, size, room);
      const { entry, lost, dropped, crowded } = made;
      if (lost > 0)
        problems.push(`${hull}: ${lost} light beams lack a mesh or a texture, so are not drawn`);
      if (dropped > 0)
        problems.push(`${hull}: ${dropped} smart lights past the most a hull may carry`);
      if (crowded > 0)
        problems.push(
          `${hull}: ${crowded} light beams are left out, past the ${EFFECT_VERTEX_CAP} vertices a hull may carry`
        );
      if (entry.layers.length + entry.flares.length > 0)
        (smartLights[hull] ??= {})[faction] = entry;
    }
  }
  return { smartLights, problems };
}
