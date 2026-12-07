import { createHash } from 'node:crypto';

const COLOR_SET_CLASS = 'EveSOFDataFactionColorSet';
const COLOR_BYTES = 18;
const SKIN_COLORS = ['Primary', 'Secondary', 'Tertiary'];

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
    for (let member = at + 10; member < at + 8 + size; member += COLOR_BYTES) {
      const name = strings[bytes.readUInt16LE(member)];
      if (!SKIN_COLORS.includes(name)) continue;
      colors[name.toLowerCase()] = [0, 1, 2].map(
        (channel) => Math.round(bytes.readFloatLE(member + 2 + channel * 4) * 1000) / 1000
      );
    }
    return SKIN_COLORS.every((name) => colors[name.toLowerCase()]) ? colors : null;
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
