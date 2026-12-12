import { createHash } from 'node:crypto';
import { stringTables } from './hologramBlack.mjs';
import { MAX_ENGINES } from '../../src/features/fittings/ring/hologram/engines.ts';

const COLOR_SET_CLASS = 'EveSOFDataFactionColorSet';
const COLOR_BYTES = 18;
const SPOTLIGHT_COLORS = ['PrimarySpotlight', 'SecondarySpotlight', 'TertiarySpotlight'];
const FIRST_SPOTLIGHT_TYPE = 36;
export const round4 = (value) => Math.round(value * 10000) / 10000 || 0;

export function parseFactionColors(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const classId = strings.indexOf(COLOR_SET_CLASS);
  if (classId < 0) return null;
  for (let at = dataStart; at + 10 <= bytes.length; at++) {
    const size = bytes.readUInt32LE(at + 4);
    const isColorSet =
      bytes.readUInt32LE(at) !== 0 &&
      bytes.readUInt16LE(at + 8) === classId &&
      at + 8 + size <= bytes.length &&
      (size - 2) % COLOR_BYTES === 0;
    if (!isColorSet) continue;
    const colors = {};
    for (let member = at + 10; member < at + 8 + size; member += COLOR_BYTES) {
      colors[strings[bytes.readUInt16LE(member)]] = [0, 1, 2].map(
        (channel) => Math.round(bytes.readFloatLE(member + 2 + channel * 4) * 1000) / 1000
      );
    }
    return colors;
  }
  return null;
}

export function spotlightColors(colors) {
  const spotlight = SPOTLIGHT_COLORS.map((name) => colors[name]);
  return spotlight.every(Boolean) ? spotlight : null;
}

export function skinSetName(albedoPath) {
  const base = albedoPath
    .split('/')
    .at(-1)
    .replace(/_a\.dds$/i, '');
  return `${base}-${createHash('md5').update(albedoPath.toLowerCase()).digest('hex').slice(0, 6)}`;
}

export function textureSetOf(textures) {
  const paths = Object.fromEntries(
    (textures ?? []).map(({ name, resFilePath }) => [name, resFilePath])
  );
  if (!paths.AlbedoMap) return null;
  return {
    name: skinSetName(paths.AlbedoMap),
    albedo: paths.AlbedoMap,
    material: paths.MaterialMap ?? null,
    roughness: paths.RoughnessMap ?? null,
    glow: paths.GlowMap ?? null,
    paint: paths.PaintMaskMap ?? null,
    dirt: paths.DirtMap ?? null,
    normal: paths.NormalMap ?? null,
  };
}

const FACTION_STRINGS = ['name', 'description', 'resPathInsert'];

export function parseResPathInsert(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  for (let member = dataStart + 10; member + 4 <= bytes.length; member += 4) {
    const name = strings[bytes.readUInt16LE(member)];
    if (!FACTION_STRINGS.includes(name)) return null;
    if (name === 'resPathInsert') return strings[bytes.readUInt16LE(member + 2)] || null;
  }
  return null;
}

export function insertedPath(path, insert) {
  const folder = path.lastIndexOf('/');
  const stub = path.lastIndexOf('_');
  if (folder < 0 || stub < folder) return null;
  return `${path.slice(0, folder + 1)}${insert}/${path.slice(folder + 1, stub)}_${insert}${path.slice(stub)}`;
}

export const SET_MAPS = ['albedo', 'material', 'roughness', 'glow', 'paint', 'dirt', 'normal'];

export function factionSet(set, insert, exists) {
  if (!insert) return set;
  const swapped = { ...set };
  for (const map of SET_MAPS) {
    const path = set[map] && insertedPath(set[map], insert);
    if (path && exists(path)) swapped[map] = path;
  }
  if (SET_MAPS.every((map) => swapped[map] === set[map])) return set;
  return { ...swapped, name: `${set.name}-${insert}` };
}

export function partSets(partKeys, areas) {
  const byNormalMap = new Map();
  for (const { normalMap, textures } of areas) {
    const set = textureSetOf(textures);
    if (!set) continue;
    byNormalMap.set(normalMap, [...(byNormalMap.get(normalMap) ?? []), set]);
  }
  const sets = partKeys.map((key) => byNormalMap.get(key)?.[0] ?? null);
  const ambiguous = partKeys.some(
    (key) => new Set((byNormalMap.get(key) ?? []).map((set) => set.name)).size > 1
  );
  return { sets, ambiguous };
}

const AREA_MATERIAL_CLASS = 'EveSOFDataAreaMaterial';
export const COLOR_TYPE_NAMES = [
  'Primary',
  'Secondary',
  'Tertiary',
  'Black',
  'White',
  'Yellow',
  'Orange',
  'Red',
  'Blue',
  'Green',
  'Cyan',
  'Fire',
  'Hull',
  'Glass',
  'Reactor',
  'Darkhull',
  'Booster',
  'Killmark',
  'PrimaryLight',
  'SecondaryLight',
  'TertiaryLight',
  'WhiteLight',
  'PrimaryHologram',
  'SecondaryHologram',
  'TertiaryHologram',
  'State0',
  'State1',
  'State2',
  'State3',
  'StateVulnerable',
  'StateInvulnerable',
  'PrimaryForcefield',
  'SecondaryForcefield',
  'PrimaryBanner',
  'PrimaryFx',
  'SecondaryFx',
  'PrimarySpotlight',
  'SecondarySpotlight',
  'TertiarySpotlight',
  'PrimaryBillboard',
];
const GLOW_COLOR_TYPES = COLOR_TYPE_NAMES.slice(0, COLOR_TYPE_NAMES.indexOf('Killmark') + 1);

const HULL_COLOR_TYPE = COLOR_TYPE_NAMES.indexOf('Hull');

const AREA_TYPE_NAMES = [
  'Primary',
  'Glass',
  'Sails',
  'Reactor',
  'Darkhull',
  'Wreck',
  'Rock',
  'Monument',
  'Ornament',
  'SimplePrimary',
  'Turret',
];

export function parseFactionAreas(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const classId = strings.indexOf(AREA_MATERIAL_CLASS);
  const areas = {};
  if (classId < 0) return areas;
  for (let at = dataStart + 2; at + 10 <= bytes.length; at++) {
    const size = bytes.readUInt32LE(at + 4);
    const type = AREA_TYPE_NAMES.indexOf(strings[bytes.readUInt16LE(at - 2)]);
    const isArea =
      type >= 0 &&
      !(type in areas) &&
      bytes.readUInt32LE(at) !== 0 &&
      bytes.readUInt16LE(at + 8) === classId &&
      at + 8 + size <= bytes.length;
    if (!isArea) continue;
    const slots = {};
    let colorType = HULL_COLOR_TYPE;
    for (let member = at + 10; member + 4 <= at + 8 + size;) {
      const name = strings[bytes.readUInt16LE(member)] ?? '';
      const slot = /^material([1-4])$/.exec(name);
      if (slot) {
        slots[slot[1]] = strings[bytes.readUInt16LE(member + 2)];
        member += 4;
      } else if (name === 'colorType' && member + 6 <= at + 8 + size) {
        colorType = bytes.readUInt32LE(member + 2);
        member += 6;
      } else break;
    }
    const named = ['1', '2', '3', '4'].map((slot) => slots[slot]);
    const first = named.find(Boolean);
    const materials = named.map((material) => material ?? (type > 0 ? first : undefined));
    if (!materials.every(Boolean)) continue;
    areas[type] = {
      materials,
      glow: GLOW_COLOR_TYPES[colorType] ?? COLOR_TYPE_NAMES[HULL_COLOR_TYPE],
    };
  }
  return areas;
}

const AREA_REACH = 2;
const AREA_CELL = 4;

function centroid(corners) {
  return [0, 1, 2].map((axis) => (corners[0][axis] + corners[1][axis] + corners[2][axis]) / 3);
}

export function triangleAreas(marked, triangles, step) {
  const cell = step * AREA_CELL;
  const cellOf = (point) => point.map((value) => Math.floor(value / cell));
  const grid = new Map();
  for (const { corners, type } of marked) {
    const point = centroid(corners);
    const key = cellOf(point).join(',');
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push({ point, type });
  }
  return triangles.map((corners) => {
    const point = centroid(corners);
    const [x, y, z] = cellOf(point);
    let nearest = (AREA_REACH * step) ** 2;
    let found = 0;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++)
          for (const other of grid.get(`${x + dx},${y + dy},${z + dz}`) ?? []) {
            const distance = other.point.reduce(
              (sum, value, axis) => sum + (value - point[axis]) ** 2,
              0
            );
            if (distance < nearest) {
              nearest = distance;
              found = other.type;
            }
          }
    return found;
  });
}

export const HULL_STRIDE = 8;

export function hullTriangles({ indices, vertexData }) {
  const corner = (i) => {
    const at = indices[i] * HULL_STRIDE;
    return [vertexData[at], vertexData[at + 1], vertexData[at + 2]];
  };
  return Array.from({ length: indices.length / 3 }, (_, i) => [
    corner(i * 3),
    corner(i * 3 + 1),
    corner(i * 3 + 2),
  ]);
}

export function areaTypesOf(runs) {
  return [...new Set(runs.flatMap((run) => run.filter((_, i) => i % 2 === 0)))].filter(
    (type) => type > 0
  );
}

export function runLengths(values) {
  const runs = [];
  for (const value of values) {
    if (runs.at(-2) === value) runs[runs.length - 1] += 1;
    else runs.push(value, 1);
  }
  return runs;
}

export function areaRuns(types, parts) {
  let at = 0;
  return parts.map((count) => {
    const runs = runLengths(types.slice(at, at + count));
    at += count;
    return runs;
  });
}

const PARAMETER_CLASS = 'EveSOFDataParameter';
const PARAMETER_BYTES = 24;
const UNSET_PARAMETER_BYTES = 6;
const BRIGHTEST = 100;

export const UNKNOWN_SURFACE = {
  diffuse: [0.05, 0.05, 0.05],
  fresnel: [0.04, 0.04, 0.04],
  dust: [0.028, 0.024, 0.019],
  gloss: 0.5,
};

export function parseMaterial(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const classId = strings.indexOf(PARAMETER_CLASS);
  if (classId < 0) return null;
  const values = {};
  for (let at = dataStart; at + 8 + UNSET_PARAMETER_BYTES <= bytes.length; at++) {
    const size = bytes.readUInt32LE(at + 4);
    const isParameter =
      bytes.readUInt32LE(at) !== 0 &&
      (size === PARAMETER_BYTES || size === UNSET_PARAMETER_BYTES) &&
      bytes.readUInt16LE(at + 8) === classId &&
      at + 8 + size <= bytes.length;
    if (!isParameter) continue;
    values[strings[bytes.readUInt16LE(at + 12)]] = [0, 1, 2].map((i) =>
      size === PARAMETER_BYTES ? round4(bytes.readFloatLE(at + 16 + i * 4)) : 0
    );
    at += 7 + size;
  }
  const { DiffuseColor, FresnelColor, DustDiffuseColor, Gloss } = values;
  if (!DiffuseColor || !FresnelColor || !Gloss) return null;
  const sane = [DiffuseColor, FresnelColor, Gloss].flat().every((v) => v >= 0 && v <= BRIGHTEST);
  if (!sane) return null;
  return {
    diffuse: DiffuseColor,
    fresnel: FresnelColor,
    dust: DustDiffuseColor ?? UNKNOWN_SURFACE.dust,
    gloss: Gloss[0],
  };
}

export function findEngines(vertices, triangles) {
  const parent = vertices.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const used = new Set();
  for (const [a, b, c] of triangles) {
    used.add(a).add(b).add(c);
    parent[find(b)] = find(a);
    parent[find(c)] = find(a);
  }
  const groups = new Map();
  for (const i of used) {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), vertices[i]]);
  }
  const pieces = [...groups.values()].map((points) => {
    const low = [0, 1, 2].map((axis) => Math.min(...points.map((p) => p[axis])));
    const high = [0, 1, 2].map((axis) => Math.max(...points.map((p) => p[axis])));
    return {
      x: (low[0] + high[0]) / 2,
      y: (low[1] + high[1]) / 2,
      z: low[2],
      radius: Math.max(high[0] - low[0], high[1] - low[1]) / 2,
    };
  });
  pieces.sort((a, b) => b.radius - a.radius);
  const engines = [];
  for (const piece of pieces) {
    const home = engines.find(
      (engine) => Math.hypot(engine.x - piece.x, engine.y - piece.y) <= engine.radius * 0.9
    );
    if (home) home.z = Math.min(home.z, piece.z);
    else engines.push({ ...piece });
  }
  return engines
    .filter((engine) => engine.radius > 0)
    .slice(0, MAX_ENGINES)
    .map(({ x, y, z, radius }) => ({ position: [x, y, z], radius }));
}

export function boosterEngines(items, centre, size) {
  const round = (value) => Math.round(value * 10000) / 10000;
  const nozzles = [];
  const placed = (items ?? [])
    .filter((item) => item?.transform?.length === 16)
    .map(({ transform: t }) => ({
      x: t[12],
      y: t[13],
      z: t[14],
      radius: Math.max(Math.hypot(t[0], t[1], t[2]), Math.hypot(t[4], t[5], t[6])) / 2,
    }))
    .sort((a, b) => b.radius - a.radius);
  for (const booster of placed) {
    const home = nozzles.find(
      (nozzle) => Math.hypot(nozzle.x - booster.x, nozzle.y - booster.y) <= nozzle.radius * 0.9
    );
    if (home) home.z = Math.min(home.z, booster.z);
    else nozzles.push({ ...booster });
  }
  const left = nozzles
    .map(({ x, y, z, radius }) => [
      round((x - centre[0]) / size),
      round((y - centre[1]) / size),
      round((z - centre[2]) / size),
      round(radius / size),
    ])
    .sort((a, b) => b[3] - a[3] || Math.abs(b[0]) - Math.abs(a[0]) || b[0] - a[0]);
  const mirrors = ([x, y, z, r], [ox, oy, oz]) =>
    Math.abs(x) > r && Math.abs(x + ox) <= r && Math.abs(y - oy) <= r && Math.abs(z - oz) <= r;
  const picked = [];
  while (left.length > 0 && picked.length < MAX_ENGINES) {
    const nozzle = left.shift();
    const mirror = left.findIndex((other) => mirrors(nozzle, other));
    const group = mirror < 0 ? [nozzle] : [nozzle, ...left.splice(mirror, 1)];
    if (picked.length + group.length <= MAX_ENGINES) picked.push(...group);
  }
  return picked;
}

const MAX_LIGHTS = 64;
const MIN_LIGHT_SCALE = 0.4;

const MAX_CONES = 8;

const primaryCones = (sets) =>
  sets.find((set) => !set.visibilityGroup && /^primary/.test(set.name));

const shownCones = (sets) =>
  (primaryCones(sets)?.items ?? [])
    .filter((item) => item.transform?.length === 16)
    .slice(0, MAX_CONES);

export function coneBones(sets) {
  if (primaryCones(sets)?.skinned !== true) return [];
  return shownCones(sets).map((item) => item.boneIndex ?? 0);
}

export function pickCones(sets, centre, size) {
  return shownCones(sets).map(({ transform: m, coneIntensity, colorType }) => [
    round4((m[12] - centre[0]) / size),
    round4((m[13] - centre[1]) / size),
    round4((m[14] - centre[2]) / size),
    round4(m[10] / size),
    round4(m[0] / size),
    coneIntensity?.[0] ?? 0.2,
    Math.min(Math.max((colorType ?? FIRST_SPOTLIGHT_TYPE) - FIRST_SPOTLIGHT_TYPE, 0), 2),
  ]);
}

const primaryLights = (sets) => sets.find((set) => /^primary/.test(set.name));

function shownLights(sets) {
  const items = primaryLights(sets)?.items ?? [];
  const seen = new Set();
  return items
    .filter((item) => item.position && (item.maxScale?.[0] ?? 0) >= MIN_LIGHT_SCALE)
    .filter((item) => {
      const key = item.position.map((value) => Math.round(value * 4)).join();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.maxScale[0] - a.maxScale[0])
    .slice(0, MAX_LIGHTS);
}

export function lightBones(sets) {
  const skinned = primaryLights(sets)?.skinned === true;
  return shownLights(sets).map((item) => (skinned ? (item.boneIndex ?? 0) : null));
}

export function pickLights(sets, centre, size) {
  return shownLights(sets).map((item) => [
    ...item.position.map((value, axis) => round4((value - centre[axis]) / size)),
    round4(item.maxScale[0] / size),
    item.colorType ?? 0,
    item.blinkRate?.[0] ?? 0,
    item.blinkPhase?.[0] ?? 0,
  ]);
}

const MAX_DECALS = 16;
export const round5 = (value) => Math.round(value * 100000) / 100000 || 0;

function rotationRows([x, y, z, w]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}

const LOGO_SET_CLASS = 'EveSOFDataLogoSet';
const LOGO_CLASS = 'EveSOFDataLogo';
const LOGO_NAMES = ['Primary', 'Secondary', 'Tertiary', 'Marking_01', 'Marking_02'];
const LOGO_USAGE = 6;
const HALF_EXTENT_TO_WIDTH = 2;

export function parseFactionLogos(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const setClass = strings.indexOf(LOGO_SET_CLASS);
  const logoClass = strings.indexOf(LOGO_CLASS);
  if (setClass < 0 || logoClass < 0) return {};
  for (let at = dataStart; at + 10 <= bytes.length; at++) {
    const size = bytes.readUInt32LE(at + 4);
    const isSet =
      bytes.readUInt32LE(at) !== 0 &&
      bytes.readUInt16LE(at + 8) === setClass &&
      at + 8 + size <= bytes.length;
    if (!isSet) continue;
    const end = at + 8 + size;
    const logos = {};
    for (let member = at + 10; member + 10 <= end; member++) {
      const length = bytes.readUInt32LE(member + 4);
      const isLogo =
        bytes.readUInt32LE(member) !== 0 &&
        bytes.readUInt16LE(member + 8) === logoClass &&
        member + 8 + length <= end;
      if (!isLogo) continue;
      const paths = [];
      for (let word = member + 10; word + 2 <= member + 8 + length; word++) {
        const path = strings[bytes.readUInt16LE(word)];
        if (path?.startsWith('res:') && !paths.includes(path)) paths.push(path);
      }
      const albedo = paths.find((path) => path.endsWith('_a.dds'));
      const mask = paths.find((path) => path.endsWith('_t.dds'));
      const fresnel = paths.find((path) => path.endsWith('_f.dds'));
      const name = strings[bytes.readUInt16LE(member - 2)];
      if (albedo && mask && name) logos[name] = { albedo, mask, fresnel };
      member += 7 + length;
    }
    if (Object.keys(logos).length > 0) return logos;
  }
  return {};
}

export const decalTexture = (item, name) =>
  item.textures?.find((texture) => texture.name === name)?.resFilePath;

export const isPlacedDecal = (item) =>
  Boolean(item.position) &&
  item.rotation?.length === 4 &&
  item.scaling?.every((value) => value !== 0) === true;

export function decalBox(item, centre, size) {
  const rotation = rotationRows(item.rotation);
  const toLocal = [0, 1, 2].map((row) => [0, 1, 2].map((column) => rotation[column][row]));
  const extent = item.scaling.map((value) => value * HALF_EXTENT_TO_WIDTH);
  const rows = toLocal.flatMap((axis, k) => [
    ...axis.map((value) => round5((value * size) / extent[k])),
    round5(
      axis.reduce((sum, value, i) => sum + value * (centre[i] - item.position[i]), 0) / extent[k] +
        0.5
    ),
  ]);
  return { rows, axis: toLocal[0].map(round5) };
}

export function pickDecals(sets, centre, size, logos = {}) {
  const items = sets.find((set) => !set.visibilityGroup && /^primary/.test(set.name))?.items ?? [];
  return items
    .filter(isPlacedDecal)
    .map((item) => {
      const isLogo = item.usage === LOGO_USAGE;
      const logo = isLogo ? logos[LOGO_NAMES[item.logoType ?? 0]] : undefined;
      return {
        item,
        isLogo,
        albedo: logo?.albedo ?? decalTexture(item, 'DecalAlbedoMap'),
        mask: logo?.mask ?? decalTexture(item, 'DecalTransparencyMap'),
        fresnel: logo?.fresnel ?? decalTexture(item, 'DecalFresnelMap'),
      };
    })
    .filter(({ albedo, mask }) => albedo && mask)
    .sort((a, b) => Number(b.isLogo) - Number(a.isLogo))
    .slice(0, MAX_DECALS)
    .map(({ item, albedo, mask, fresnel }) => ({
      albedo,
      mask,
      fresnel,
      ...decalBox(item, centre, size),
    }));
}
