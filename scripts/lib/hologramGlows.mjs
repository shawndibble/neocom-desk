import { tintSlots } from './hologramPlanes.mjs';
import { decalBox, decalTexture, isPlacedDecal, round4 } from './hologramSkins.mjs';

const CYLINDRICAL_USAGE = 4;
const FLAT_USAGE = 5;
const DEFAULT_COLOR_TYPE = 0;
export const MAX_GLOWS = 16;
export const MAX_GLOW_PAIRS = 4;
export const GLOW_FLOATS = 20;

const parameterOf = (item, name) =>
  item.parameters?.find((parameter) => parameter?.name === name)?.value ?? [];

const litArea = ([deep, wide, high], cylindrical) =>
  cylindrical ? Math.PI * Math.max(wide, high) * deep : wide * high;

const brightest = (weighed, most) =>
  new Set(
    weighed
      .toSorted((a, b) => b.weight - a.weight)
      .slice(0, most)
      .map(({ key }) => key)
  );

function glowDecals(sets) {
  const found = [];
  let mirrored = 0;
  for (const set of sets) {
    if (set.visibilityGroup) continue;
    for (const item of set.items) {
      const cylindrical = item.usage === CYLINDRICAL_USAGE;
      if (!cylindrical && item.usage !== FLAT_USAGE) continue;
      if (item.unreadable || !isPlacedDecal(item)) continue;
      const maps = [decalTexture(item, 'DecalTransparencyMap'), decalTexture(item, 'DecalGlowMap')];
      if (!maps.every(Boolean)) continue;
      if (item.scaling.some((value) => value < 0)) {
        mirrored++;
        continue;
      }
      const [strength = 1] = parameterOf(item, 'DecalIntensityData');
      const intensity = cylindrical ? strength : strength * strength;
      found.push({
        key: found.length,
        item,
        cylindrical,
        maps,
        pair: maps.join(),
        intensity,
        weight: litArea(item.scaling, cylindrical) * intensity,
      });
    }
  }
  return { found, mirrored };
}

function shedMost(found) {
  const pairs = new Map();
  for (const { pair, weight } of found) pairs.set(pair, (pairs.get(pair) ?? 0) + weight);
  const drawn = brightest(
    [...pairs].map(([key, weight]) => ({ key, weight })),
    MAX_GLOW_PAIRS
  );
  const kept = brightest(
    found.filter(({ pair }) => drawn.has(pair)),
    MAX_GLOWS
  );
  return found.filter(({ key }) => kept.has(key));
}

export function pickGlows(sets, centre, size) {
  const { tints, slot } = tintSlots();
  const { found, mirrored } = glowDecals(sets);
  const kept = shedMost(found);
  const picked = [];
  for (const { item, cylindrical, maps, pair, intensity } of kept) {
    const [scrollX = 0, scrollY = 0, turn = 0, repeats = 0] = parameterOf(
      item,
      'DecalTextureScaling'
    );
    const [offsetX = 0, offsetY = 0] = parameterOf(item, 'DecalTextureOffset');
    const row = [
      ...decalBox(item, centre, size).rows,
      cylindrical ? 1 : 0,
      ...[repeats, scrollX, scrollY, turn, offsetX, offsetY].map(round4),
      slot({
        type: item.glowColorType ?? DEFAULT_COLOR_TYPE,
        intensity: round4(intensity),
        saturation: 1,
      }),
    ];
    const group = picked.find((other) => other.pair === pair);
    if (group) group.items.push(row);
    else picked.push({ pair, maps, items: [row] });
  }
  return {
    sets: picked.map(({ maps, items }) => ({ maps, items })),
    tints,
    dropped: found.length - kept.length,
    mirrored,
  };
}
