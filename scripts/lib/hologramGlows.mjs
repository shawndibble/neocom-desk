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
  const pairs = new Set();
  const kept = new Set();
  for (const glow of found.toSorted((a, b) => b.weight - a.weight)) {
    if (kept.size === MAX_GLOWS) break;
    if (!pairs.has(glow.pair) && pairs.size === MAX_GLOW_PAIRS) continue;
    pairs.add(glow.pair);
    kept.add(glow);
  }
  return found.filter((glow) => kept.has(glow));
}

export function pickGlows(sets, centre, size) {
  const { tints, slot } = tintSlots();
  const { found, mirrored } = glowDecals(sets);
  const kept = shedMost(found);
  const picked = new Map();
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
    if (!picked.has(pair)) picked.set(pair, { maps, items: [] });
    picked.get(pair).items.push(row);
  }
  return {
    sets: [...picked.values()],
    tints,
    dropped: found.length - kept.length,
    mirrored,
  };
}
