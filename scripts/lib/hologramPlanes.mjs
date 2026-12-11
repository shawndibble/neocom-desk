import { createHash } from 'node:crypto';
import { stringTables } from './hologramBlack.mjs';
import { COLOR_TYPE_NAMES, round4, round5 } from './hologramSkins.mjs';

const VIDEO_USAGES = [2, 3];
const HAZE_USAGE = 5;
const MAX_PLANES = 256;
const LUMA = [0.2126, 0.7152, 0.0722];
const UNSET_COLORS = { PrimaryBillboard: [2.5, 2.5, 2.5] };
const BLACK = [0, 0, 0];
const round3 = (value) => Math.round(value * 1000) / 1000 || 0;

function tintOf(item, sof6) {
  if (sof6)
    return {
      type: item.colorType ?? 0,
      intensity: round4(item.intensity?.[0] ?? 1),
      saturation: round4(item.saturation?.[0] ?? 1),
    };
  return {
    group: item.groupIndex ?? -1,
    color: (item.color ?? [1, 1, 1]).slice(0, 3).map(round3),
  };
}

export function tintSlots() {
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
  return { tints, slot };
}

export function pickPlanes(sets, centre, size, sof6) {
  const { tints, slot } = tintSlots();
  let room = MAX_PLANES;
  let unreadable = 0;
  let unmapped = 0;
  const picked = [];
  for (const set of sets) {
    if (set.unreadable) {
      unreadable++;
      continue;
    }
    if (set.visibilityGroup || set.skinned || VIDEO_USAGES.includes(set.usage ?? 0)) continue;
    const maps = [set.layer1MapResPath, set.layer2MapResPath, set.maskMapResPath];
    if (!maps.every(Boolean)) {
      unmapped++;
      continue;
    }
    const readable = set.items.filter((item) => !item.unreadable);
    unreadable += set.items.length - readable.length;
    const items = readable
      .filter((item) => item.position && item.scaling?.[0] && item.scaling[1])
      .slice(0, room)
      .map((item) => [
        ...item.position.map((value, axis) => round4((value - centre[axis]) / size)),
        ...(item.rotation ?? [0, 0, 0, 1]).map(round5),
        round5(item.scaling[0] / size),
        round5(item.scaling[1] / size),
        ...(item.layer1Transform ?? [0, 0, 0, 0]).map(round4),
        ...(item.layer2Transform ?? [0, 0, 0, 0]).map(round4),
        ...(item.layer1Scroll ?? [0, 0, 0, 0]).map(round4),
        ...(item.layer2Scroll ?? [0, 0, 0, 0]).map(round4),
        item.maskMapAtlasIndex ?? 0,
        slot(tintOf(item, sof6)),
      ]);
    if (items.length === 0) continue;
    room -= items.length;
    picked.push({
      maps,
      haze: set.usage === HAZE_USAGE ? 1 : 0,
      atlas: set.atlasSize ?? 1,
      items,
    });
  }
  return { sets: picked, tints, unreadable, unmapped };
}

function saturated(color, saturation) {
  const grey = color.reduce((sum, value, channel) => sum + value * LUMA[channel], 0);
  return color.map((value) => grey + (value - grey) * saturation);
}

export function planeTints(tints, colors, factionPlanes) {
  return tints.map((tint) => {
    if ('group' in tint) return factionPlanes[tint.group] ?? tint.color;
    const name = COLOR_TYPE_NAMES[tint.type];
    const color = colors[name] ?? UNSET_COLORS[name] ?? BLACK;
    return saturated(
      color.map((value) => value * tint.intensity),
      tint.saturation
    ).map(round4);
  });
}

export function planeEntries(picks, files, types, factionColors, factionPlanes, kind = 'plane') {
  const planes = {};
  const tints = {};
  const problems = [];
  for (const [hull, { sets }] of Object.entries(picks)) {
    const drawn = sets
      .filter((set) => set.maps.every((resPath) => files.has(resPath)))
      .map((set) => ({ ...set, maps: set.maps.map((resPath) => files.get(resPath)) }));
    if (drawn.length < sets.length)
      problems.push(`${hull}: a ${kind} set lacks a texture, so it is not drawn`);
    if (drawn.length > 0) planes[hull] = drawn;
  }
  for (const [hull, faction] of types) {
    const key = `${hull}__${faction}`;
    if (!planes[hull] || tints[key]) continue;
    const colors = factionColors[faction];
    if (!colors && picks[hull].tints.some((tint) => 'type' in tint))
      problems.push(`${key}: the faction has no colours, so its ${kind}s are black`);
    tints[key] = planeTints(picks[hull].tints, colors ?? {}, factionPlanes[faction] ?? {});
  }
  return { planes, tints, problems };
}

const FACTION_PLANE_CLASS = 'EveSOFDataFactionPlaneSet';
const LARGEST_FACTION_PLANE = 64;

export function parseFactionPlanes(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const classId = strings.indexOf(FACTION_PLANE_CLASS);
  const planes = {};
  if (classId < 0) return planes;
  for (let at = dataStart; at + 10 <= bytes.length; at++) {
    const size = bytes.readUInt32LE(at + 4);
    const isPlane =
      bytes.readUInt32LE(at) !== 0 &&
      size <= LARGEST_FACTION_PLANE &&
      bytes.readUInt16LE(at + 8) === classId &&
      at + 8 + size <= bytes.length;
    if (!isPlane) continue;
    const end = at + 8 + size;
    let group = -1;
    let color = BLACK;
    for (let member = at + 10; member + 4 <= end;) {
      const name = strings[bytes.readUInt16LE(member)];
      if (name === 'groupIndex' && member + 6 <= end) {
        group = bytes.readUInt32LE(member + 2);
        member += 6;
      } else if (name === 'name') {
        member += 4;
      } else if (name === 'color' && member + 18 <= end) {
        const from = member + 2;
        color = [0, 1, 2].map((channel) => round3(bytes.readFloatLE(from + channel * 4)));
        member += 18;
      } else break;
    }
    if (group !== -1) planes[group] = color;
    at += 7 + size;
  }
  return planes;
}

export function planeTextures(picks) {
  return [...new Set(picks.flatMap((pick) => pick?.sets.flatMap((set) => set.maps) ?? []))];
}

export function planeFileName(resPath) {
  const path = resPath.toLowerCase();
  const base = path
    .split('/')
    .at(-1)
    .replace(/\.dds$/, '');
  return `${base}-${createHash('md5').update(path).digest('hex').slice(0, 6)}`;
}
