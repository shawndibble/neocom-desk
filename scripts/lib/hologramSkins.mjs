import { createHash } from 'node:crypto';

const COLOR_SET_CLASS = 'EveSOFDataFactionColorSet';
const COLOR_BYTES = 18;
const SKIN_COLORS = ['Primary', 'Secondary', 'Tertiary'];
const SPOTLIGHT_COLORS = ['PrimarySpotlight', 'SecondarySpotlight', 'TertiarySpotlight'];
const FIRST_SPOTLIGHT_TYPE = 36;

function stringTables(bytes) {
  const tables = [];
  let offset = 8;
  for (const encoding of ['latin1', 'utf16le']) {
    const end = offset + 4 + bytes.readUInt32LE(offset);
    tables.push(bytes.toString(encoding, offset + 6, end).split('\0'));
    offset = end;
  }
  return { strings: tables[0], dataStart: offset };
}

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
    const spotlights = {};
    for (let member = at + 10; member < at + 8 + size; member += COLOR_BYTES) {
      const name = strings[bytes.readUInt16LE(member)];
      const rgb = [0, 1, 2].map(
        (channel) => Math.round(bytes.readFloatLE(member + 2 + channel * 4) * 1000) / 1000
      );
      if (SPOTLIGHT_COLORS.includes(name)) spotlights[name] = rgb;
      if (SKIN_COLORS.includes(name)) colors[name.toLowerCase()] = rgb;
    }
    if (!SKIN_COLORS.every((name) => colors[name.toLowerCase()])) return null;
    const spotlight = SPOTLIGHT_COLORS.map((name) => spotlights[name]);
    return spotlight.every(Boolean) ? { ...colors, spotlight } : colors;
  }
  return null;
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
    normal: paths.NormalMap ?? null,
  };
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

export function parseFactionMaterials(bytes) {
  const { strings, dataStart } = stringTables(bytes);
  const classId = strings.indexOf(AREA_MATERIAL_CLASS);
  if (classId < 0) return null;
  for (let at = dataStart; at + 10 <= bytes.length; at++) {
    const size = bytes.readUInt32LE(at + 4);
    const isMaterialSet =
      bytes.readUInt32LE(at) !== 0 &&
      bytes.readUInt16LE(at + 8) === classId &&
      at + 8 + size <= bytes.length &&
      (size - 2) % 4 === 0;
    if (!isMaterialSet) continue;
    const slots = {};
    for (let member = at + 10; member < at + 8 + size; member += 4) {
      const slot = /^material([1-4])$/.exec(strings[bytes.readUInt16LE(member)] ?? '');
      if (slot) slots[slot[1]] = strings[bytes.readUInt16LE(member + 2)];
    }
    const names = ['1', '2', '3', '4'].map((slot) => slots[slot]);
    return names.every(Boolean) ? names : null;
  }
  return null;
}

const FAMILY_COLORS = {
  black: [0.05, 0.05, 0.055],
  blue: [0.1, 0.25, 0.7],
  brass: [0.7, 0.55, 0.2],
  brown: [0.4, 0.24, 0.12],
  chrome: [0.8, 0.8, 0.82],
  copper: [0.72, 0.4, 0.25],
  gold: [0.85, 0.65, 0.2],
  green: [0.15, 0.45, 0.2],
  grey: [0.35, 0.36, 0.38],
  orange: [0.9, 0.4, 0.08],
  red: [0.7, 0.07, 0.06],
  silver: [0.75, 0.76, 0.78],
  white: [0.85, 0.85, 0.84],
  yellow: [0.95, 0.7, 0.08],
};
const DARK_TONES = new Set([
  'charcoal',
  'deadstar',
  'midnight',
  'obsidian',
  'onyx',
  'darksteel',
  'gunmetal',
  'machine',
  'graphite',
  'darknavy',
  'darkfrost',
  'deepocean',
  'pine',
  'uranium',
  'blood',
  'berry',
]);
const PALE_TONES = new Set(['pale', 'ghost', 'ivory', 'bone', 'cold', 'frost', 'sand', 'dust']);
const METAL_FINISHES = new Set(['metallic', 'polished', 'brushed']);
const NEUTRAL_FAMILIES = new Set(['black', 'grey', 'chrome', 'silver', 'gold', 'copper', 'brass']);
const FINISH_ROUGHNESS = {
  polished: 0.15,
  coated: 0.25,
  enamel: 0.3,
  metallic: 0.35,
  brushed: 0.45,
  matt: 0.75,
};
const TONE_OVERRIDES = {
  bluedsteel: { color: [0.1, 0.13, 0.19], metal: 0.65 },
  rust: { color: [0.5, 0.25, 0.11], metal: 0 },
  gunmetal: { color: [0.24, 0.22, 0.21], metal: 0.65 },
  darksteel: { color: [0.34, 0.32, 0.3], metal: 0.65 },
};
const FALLBACK = { color: [0.3, 0.3, 0.32], metal: 0.5, rough: 0.5 };

const round = (value) => Math.round(value * 1000) / 1000;

export function surfaceOf(materialName) {
  const [family, tone, finish] = materialName.split('_');
  const base = FAMILY_COLORS[family];
  if (!base) return FALLBACK;
  const override = TONE_OVERRIDES[tone];
  if (override) {
    return {
      color: override.color,
      metal: override.metal,
      rough: FINISH_ROUGHNESS[finish] ?? 0.5,
    };
  }
  const lightness = DARK_TONES.has(tone) ? 0.45 : 1;
  const colour = base.map((channel) => {
    const toned = channel * lightness;
    return PALE_TONES.has(tone) ? toned + (1 - toned) * 0.35 : toned;
  });
  const metallic = METAL_FINISHES.has(finish) || METAL_FINISHES.has(tone);
  return {
    color: colour.map(round),
    metal: metallic ? (NEUTRAL_FAMILIES.has(family) ? 0.65 : 0.5) : 0,
    rough: FINISH_ROUGHNESS[finish] ?? FINISH_ROUGHNESS[tone] ?? 0.5,
  };
}

const MATERIAL_HEADER = 167;

export function parseMaterial(name, bytes) {
  const start = MATERIAL_HEADER + name.length;
  if (start + 100 > bytes.length) return null;
  const read = (at, count) =>
    Array.from({ length: count }, (_, i) => bytes.readFloatLE(at + i * 4));
  const groups = [read(start, 4), read(start + 32, 4), read(start + 64, 4)];
  if (
    !groups.every((group) => group[3] === 1 && group.every((value) => value >= 0 && value <= 4))
  ) {
    return null;
  }
  const gloss = bytes.readFloatLE(start + 96);
  if (!(gloss >= 0 && gloss <= 1)) return null;
  return {
    diffuse: groups[0].slice(0, 3),
    fresnel: groups[2].slice(0, 3),
    gloss,
  };
}

export function surfaceFromMaterial({ diffuse, fresnel, gloss }) {
  const encode = (value) => round(Math.pow(Math.min(1, value), 1 / 2.2));
  const reflect = (fresnel[0] + fresnel[1] + fresnel[2]) / 3;
  const metal = Math.min(1, Math.max(0, (reflect - 0.04) / 0.3));
  return {
    color: diffuse.map((value, i) => encode(Math.max(value, fresnel[i] * metal))),
    metal: round(metal),
    rough: round(1 - gloss),
  };
}

export function tintBaseMetals(factionName, materials, primary) {
  if (!factionName.endsWith('base')) return materials;
  const luma = (rgb) => (rgb[0] + rgb[1] + rgb[2]) / 3;
  const bronze = primary.map((channel) => (channel * 0.5 + luma(primary) * 0.5) * 0.75);
  return materials.map((material) => {
    const spread = Math.max(...material.color) - Math.min(...material.color);
    if (luma(material.color) > 0.3 || spread > 0.15) return material;
    return {
      color: material.color.map((channel, i) => round(channel * 0.25 + bronze[i] * 0.75)),
      metal: Math.min(material.metal, 0.4),
      rough: material.rough,
    };
  });
}

const MAX_ENGINES = 8;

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

const MAX_LIGHTS = 64;
const MIN_LIGHT_SCALE = 0.4;

const MAX_CONES = 8;

export function pickCones(sets, centre, size) {
  const items = sets.find((set) => !set.visibilityGroup && /^primary/.test(set.name))?.items ?? [];
  const round = (value) => Math.round(value * 10000) / 10000;
  return items
    .filter((item) => item.transform?.length === 16)
    .slice(0, MAX_CONES)
    .map(({ transform: m, coneIntensity, colorType }) => [
      round((m[12] - centre[0]) / size),
      round((m[13] - centre[1]) / size),
      round((m[14] - centre[2]) / size),
      round(m[10] / size),
      round(m[0] / size),
      coneIntensity?.[0] ?? 0.2,
      Math.min(Math.max((colorType ?? FIRST_SPOTLIGHT_TYPE) - FIRST_SPOTLIGHT_TYPE, 0), 2),
    ]);
}

export function pickLights(sets, centre, size) {
  const items = sets.find((set) => /^primary/.test(set.name))?.items ?? [];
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
    .slice(0, MAX_LIGHTS)
    .map((item) => [
      ...item.position.map(
        (value, axis) => Math.round(((value - centre[axis]) / size) * 10000) / 10000
      ),
      Math.round((item.maxScale[0] / size) * 10000) / 10000,
      item.colorType ?? 0,
      item.blinkRate?.[0] ?? 0,
      item.blinkPhase?.[0] ?? 0,
    ]);
}

const MAX_DECALS = 16;
const round5 = (value) => Math.round(value * 100000) / 100000 || 0;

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

export function pickDecals(sets, centre, size, logos = {}) {
  const items = sets.find((set) => !set.visibilityGroup && /^primary/.test(set.name))?.items ?? [];
  return items
    .filter(
      (item) =>
        item.position && item.rotation?.length === 4 && item.scaling?.every((value) => value !== 0)
    )
    .map((item) => {
      const isLogo = item.usage === LOGO_USAGE;
      const logo = isLogo ? logos[LOGO_NAMES[item.logoType ?? 0]] : undefined;
      return {
        item,
        isLogo,
        albedo:
          logo?.albedo ?? item.textures?.find(({ name }) => name === 'DecalAlbedoMap')?.resFilePath,
        mask:
          logo?.mask ??
          item.textures?.find(({ name }) => name === 'DecalTransparencyMap')?.resFilePath,
        fresnel: logo?.fresnel,
      };
    })
    .filter(({ albedo, mask }) => albedo && mask)
    .sort((a, b) => Number(b.isLogo) - Number(a.isLogo))
    .slice(0, MAX_DECALS)
    .map(({ item, albedo, mask, fresnel }) => {
      const rotation = rotationRows(item.rotation);
      const toLocal = [0, 1, 2].map((row) => [0, 1, 2].map((column) => rotation[column][row]));
      const extent = item.scaling.map((value) => value * HALF_EXTENT_TO_WIDTH);
      const rows = toLocal.flatMap((axis, k) => [
        ...axis.map((value) => round5((value * size) / extent[k])),
        round5(
          axis.reduce((sum, value, i) => sum + value * (centre[i] - item.position[i]), 0) /
            extent[k] +
            0.5
        ),
      ]);
      return { albedo, mask, fresnel, rows, axis: toLocal[0].map(round5) };
    });
}
