import {
  compose,
  curveValue,
  everyNode,
  IDENTITY,
  listed,
  multiply,
  playedRange,
  reachOf,
  restActions,
  rowOf,
  write,
} from './hologramEffects.mjs';
import { COLOR_TYPE_NAMES, round4, round5 } from './hologramSkins.mjs';

export const POINT_LIGHT_CAP = 16;
export const POINT_LIGHT_FLOOR = 1;
const SAMPLES = 64;
const NOISE_MEAN = 0.5;
const SAME = 1e-3;
const NO_BONE = 0xffffffff;
const INHERITS = 'EveChildInheritProperties';
const WHITE = [1, 1, 1, 1];
const ORIGIN = [0, 0, 0];
const NO_OFFSET = [0, 0, 0, 0];
const OUTER_SCALE = 2;
const OWN_SCALE = 1;
const UNREAD_DRIVER = 'a light driven by a part of its file that is not read';

const placedIn = (point, frame) =>
  rowOf(frame, 3).map(
    (shift, axis) =>
      shift + point.reduce((sum, value, row) => sum + value * frame[row * 4 + axis], 0)
  );
export const boned = (index) => index !== undefined && index !== NO_BONE;
const brightnessOf = ({ light }) => Math.max(...light);

function shining(
  { color = WHITE, brightness = 1, radius = 0, noiseAmplitude = 0, scaleBrightness = true },
  reach = OWN_SCALE
) {
  const wide = radius * reach;
  const flicker = noiseAmplitude === 0 ? 1 : NOISE_MEAN * noiseAmplitude;
  const level = brightness * flicker * (scaleBrightness ? wide : 1);
  return { radius: wide, light: color.slice(0, 3).map((value) => value * level) };
}

function sourceValue(binding, time, colors) {
  const source = binding.sourceObject;
  if (source.unread) throw new Error(UNREAD_DRIVER);
  if (source.class === INHERITS) {
    const color = colors[binding.sourceAttribute];
    if (!color)
      throw new Error(
        `a light of the faction colour ${binding.sourceAttribute}, which the faction lacks`
      );
    return color;
  }
  try {
    return curveValue(source, time);
  } catch {
    throw new Error(`a light driven by a ${source.class}`);
  }
}

function settled(light, bound, frame, colors) {
  const reach = reachOf(frame);
  const samples = bound.length > 0 ? SAMPLES : 1;
  const sum = { at: [0, 0, 0], radius: 0, light: [0, 0, 0] };
  for (let sample = 0; sample < samples; sample++) {
    const now = { ...light };
    for (const { binding, range } of bound) {
      const time = range[0] + ((range[1] - range[0]) * (sample + 0.5)) / samples;
      write(
        now,
        binding.destinationAttribute ?? '',
        sourceValue(binding, time, colors),
        binding.scale ?? 1,
        binding.offset ?? NO_OFFSET
      );
    }
    const lit = shining(now, reach);
    const at = placedIn(now.position ?? ORIGIN, frame);
    sum.radius += lit.radius / samples;
    for (let axis = 0; axis < 3; axis++) {
      sum.at[axis] += at[axis] / samples;
      sum.light[axis] += lit.light[axis] / samples;
    }
  }
  return sum;
}

const partsOf = (root) => everyNode(root, (node) => (node.objects ?? []).filter(Boolean));
const holdsLights = (node) => partsOf(node).some((part) => (part.lights ?? []).length > 0);

function restDrivers(nodes, played) {
  const actions = nodes
    .flatMap((node) => node.controllers ?? [])
    .filter(Boolean)
    .flatMap((controller) => restActions(controller))
    .map(({ action }) => action);
  const plays = [
    ...played,
    ...actions.filter((action) => action.class === 'Tr2ActionPlayCurveSet'),
  ];
  const steered = new Set(
    actions.flatMap((action) =>
      (action.curveSet?.bindings ?? []).map((binding) => binding?.destinationObject)
    )
  );
  const every = nodes.flatMap((node) => node.curveSets ?? []).filter(Boolean);
  const sets = every
    .filter((set) => !set.unread)
    .map((set) => ({
      ...set,
      curves: (set.curves ?? []).filter(Boolean),
      bindings: (set.bindings ?? []).filter(Boolean),
    }));
  const ranges = new Map(sets.map((set) => [set, playedRange(set, plays)]));
  const owners = new Map(
    sets.toReversed().flatMap((set) => set.curves.map((curve) => [curve, set]))
  );
  const bound = sets.flatMap((set) => {
    const own = ranges.get(set);
    if (!own) return [];
    return set.bindings
      .filter((binding) => binding.sourceObject)
      .map((binding) => ({
        binding,
        range: ranges.get(owners.get(binding.sourceObject)) ?? own,
      }));
  });
  const bindings = sets.flatMap((set) => set.bindings);
  return {
    bound,
    steered,
    blind: every.length > sets.length || bindings.some((binding) => binding.unread),
    sourceless: new Set(
      bindings
        .filter((binding) => !binding.sourceObject)
        .map((binding) => binding.destinationObject)
    ),
  };
}

function restLight(light, { bound, steered, blind, sourceless }, frame, colors) {
  if (!light || light.unread) throw new Error('a light it could not read');
  if (light.class !== 'Tr2PointLight') throw new Error('a spot light');
  if (boned(light.boneIndex)) throw new Error('a light bound to a bone');
  if (blind || sourceless.has(light)) throw new Error(UNREAD_DRIVER);
  const own = bound.filter(({ binding }) => binding.destinationObject === light);
  if (steered.has(light) || own.some(({ binding }) => steered.has(binding)))
    throw new Error('a light driven by what the ship does');
  return settled(light, own, frame, colors);
}

export function restLights(root, placement = {}, played = [], colors = {}) {
  const drivers = restDrivers(partsOf(root), played);
  const lights = [];
  const skipped = new Set();
  const placed = {
    ...root,
    scaling: placement.scaling,
    rotation: placement.rotation,
    translation: placement.translation,
    useSRT: true,
  };
  const walk = (node, parent) => {
    if (node.display === false) return;
    if (node.unread) {
      skipped.add('whatever a part of its file that is not read lights');
      return;
    }
    if ((node.transformModifiers ?? []).length > 0) {
      if (holdsLights(node)) skipped.add('a light on a part that turns');
      return;
    }
    const local =
      node.useSRT === false
        ? (node.localTransform ?? IDENTITY)
        : compose(node.scaling, node.rotation, node.translation);
    const frame = multiply(local, parent);
    for (const light of node.lights ?? []) {
      try {
        const lit = restLight(light, drivers, frame, colors);
        if (lit.radius > 0 && brightnessOf(lit) > 0) lights.push(lit);
      } catch (error) {
        skipped.add(error.message);
      }
    }
    for (const child of node.objects ?? []) if (child) walk(child, frame);
  };
  walk(placed, IDENTITY);
  return { lights, skipped: [...skipped] };
}

function hazeSkipReason(item, light, name, colors) {
  if (item.unreadable || !light || light.unreadable) return 'a haze light it could not read';
  if (boned(item.boneIndex)) return 'a haze light bound to a bone';
  if (item.boosterGainInfluence) return 'a haze light that follows the engines';
  if ((light.saturation ?? 1) !== 1) return 'a haze light whose colour is thinned';
  if (!colors[name]) return `a haze light of the faction colour ${name}, which the faction lacks`;
  return null;
}

export function hazeLights(sets, colors, groups) {
  const lights = [];
  const skipped = new Set();
  for (const set of sets) {
    if (!groups.includes(set?.visibilityGroup ?? 'primary')) continue;
    if (!set || set.unreadable) {
      skipped.add('a haze light it could not read');
      continue;
    }
    for (const item of (set.items ?? []).filter(Boolean)) {
      const name = COLOR_TYPE_NAMES[item.colorType ?? 0];
      const frame = compose(undefined, item.rotation, item.position);
      const scale = Math.max(...(item.scaling ?? [1]));
      for (const light of item.lights ?? []) {
        const reason = hazeSkipReason(item, light, name, colors);
        if (reason) {
          skipped.add(reason);
          continue;
        }
        const lit = shining({
          color: colors[name],
          brightness: light.intensity ?? 1,
          radius: (light.outerScaleMultiplier ?? OUTER_SCALE) * scale,
          noiseAmplitude: light.noiseAmplitude ?? 0,
        });
        if (lit.radius > 0 && brightnessOf(lit) > 0)
          lights.push({ at: placedIn(light.translation ?? ORIGIN, frame), ...lit });
      }
    }
  }
  return { lights, skipped: [...skipped] };
}

function joinLights(lights) {
  const joined = new Map();
  for (const { at, radius, light } of lights) {
    const place = [...at, radius].map(round4).join();
    const before = joined.get(place)?.light ?? [0, 0, 0];
    joined.set(place, { at, radius, light: light.map((value, i) => value + before[i]) });
  }
  return [...joined.values()];
}

export function pointLightEntry(lights, centre, size) {
  const joined = joinLights(lights);
  const ranked = joined
    .filter((light) => brightnessOf(light) >= POINT_LIGHT_FLOOR)
    .toSorted((a, b) => brightnessOf(b) - brightnessOf(a));
  const kept = ranked.slice(0, POINT_LIGHT_CAP);
  const next = ranked[POINT_LIGHT_CAP];
  const same = (light) => brightnessOf(light) - brightnessOf(next) <= SAME * brightnessOf(next);
  if (next && !same(kept[0])) while (same(kept.at(-1))) kept.pop();
  return {
    dropped: ranked.length - kept.length,
    faint: joined.length - ranked.length,
    entry: kept.flatMap(({ at, radius, light }) => [
      ...at.map((value, axis) => round5((value - centre[axis]) / size)),
      round5(radius / size),
      ...light.map(round4),
    ]),
  };
}

export async function pickPointLights({ reader, picks, types, factionGroups, factionColors }) {
  const pointLights = {};
  const left = new Map();
  const note = (what, hull) => left.set(what, (left.get(what) ?? new Set()).add(hull));
  for (const [hull, pick] of Object.entries(picks)) {
    const factions = new Set(types.filter(([name]) => name === hull).map(([, faction]) => faction));
    for (const faction of factions) {
      const colors = factionColors[faction];
      const groups = factionGroups[faction] ?? [];
      if (!colors) {
        note(`the faction ${faction} has no colours`, hull);
        continue;
      }
      const haze = hazeLights(pick.haze, colors, groups);
      const found = [...haze.lights];
      for (const part of haze.skipped) note(part, hull);
      for (const set of pick.sets) {
        if (!groups.includes(set.visibilityGroup)) continue;
        if (set.unreadable) {
          note('a child set could not be read', hull);
          continue;
        }
        for (const item of set.items) {
          try {
            const { lights, skipped } = await reader.lights(pick.controllers, item, colors);
            found.push(...lights);
            for (const part of skipped) note(part, hull);
          } catch (error) {
            note(error.message, hull);
          }
        }
      }
      const { entry, dropped, faint } = pointLightEntry(found, pick.centre, pick.size);
      if (entry.length > 0) (pointLights[hull] ??= {})[faction] = entry;
      if (faint > 0) note(`too faint to show, under a level of ${POINT_LIGHT_FLOOR}`, hull);
      if (dropped > 0) note(`the dimmest, past the ${POINT_LIGHT_CAP} a hull may carry`, hull);
    }
  }
  return {
    pointLights,
    problems: [...left].map(
      ([what, names]) => `point lights left out on ${listed([...names])}: ${what}`
    ),
  };
}

export function unflownProblems(what, names, flown) {
  const lost = names.filter((name) => !flown.has(name));
  if (lost.length === 0) return [];
  return [`${what} are switched off for ${lost.join(', ')}, which no ship flies: check the name`];
}
