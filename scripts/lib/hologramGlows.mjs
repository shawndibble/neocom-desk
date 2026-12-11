import { decalBox, decalTexture, isPlacedDecal, round4 } from './hologramSkins.mjs';

const CYLINDRICAL_USAGE = 4;
const FLAT_USAGE = 5;
const DEFAULT_COLOR_TYPE = 0;
export const MAX_GLOWS = 16;
export const GLOW_FLOATS = 20;

const parameterOf = (item, name) =>
  item.parameters?.find((parameter) => parameter?.name === name)?.value ?? [];

export function pickGlows(sets, centre, size) {
  const tints = [];
  const keys = [];
  const slot = (tint) => {
    const key = JSON.stringify(tint);
    if (!keys.includes(key)) {
      keys.push(key);
      tints.push(tint);
    }
    return keys.indexOf(key);
  };
  const picked = [];
  let room = MAX_GLOWS;
  let dropped = 0;
  for (const set of sets) {
    if (set.visibilityGroup) continue;
    for (const item of set.items) {
      const cylindrical = item.usage === CYLINDRICAL_USAGE;
      if (!cylindrical && item.usage !== FLAT_USAGE) continue;
      if (item.unreadable || !isPlacedDecal(item)) continue;
      const maps = [decalTexture(item, 'DecalTransparencyMap'), decalTexture(item, 'DecalGlowMap')];
      if (!maps.every(Boolean)) continue;
      if (room === 0) {
        dropped++;
        continue;
      }
      room--;
      const [scrollX = 0, scrollY = 0, turn = 0, repeats = 0] = parameterOf(
        item,
        'DecalTextureScaling'
      );
      const [offsetX = 0, offsetY = 0] = parameterOf(item, 'DecalTextureOffset');
      const [intensity = 1] = parameterOf(item, 'DecalIntensityData');
      const row = [
        ...decalBox(item, centre, size).rows,
        cylindrical ? 1 : 0,
        ...[repeats, scrollX, scrollY, turn, offsetX, offsetY].map(round4),
        slot({
          type: item.glowColorType ?? DEFAULT_COLOR_TYPE,
          intensity: round4(cylindrical ? intensity : intensity * intensity),
          saturation: 1,
        }),
      ];
      const group = picked.find((other) => other.maps.join() === maps.join());
      if (group) group.items.push(row);
      else picked.push({ maps, items: [row] });
    }
  }
  return { sets: picked, tints, dropped };
}
