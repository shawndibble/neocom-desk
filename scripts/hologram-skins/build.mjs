import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { readDecalSets, readPlaneSets, readSpotlightSets, readSpriteSets } from './blackLights.mjs';
import { hullFrame, readEngines } from './boosters.mjs';
import {
  factionSet,
  parseResPathInsert,
  pickDecals,
  pickCones,
  pickLights,
  parseFactionColors,
  parseFactionLogos,
  SET_MAPS,
  spotlightColors,
  parseFactionAreas,
  triangleAreas,
  hullTriangles,
  areaTypesOf,
  areaRuns,
  parseMaterial,
  UNKNOWN_SURFACE,
  partSets,
} from '../lib/hologramSkins.mjs';
import {
  parseFactionPlanes,
  pickPlanes,
  planeFileName,
  planeTextures,
  planeTints,
} from '../lib/hologramPlanes.mjs';

const USAGE = `Usage: node scripts/hologram-skins/build.mjs --hologram <checkout of EVEShipFit/hologram> [options]

  --out <dir>        where the skins go (default: .cache/hologram-skins)
  --cache-dir <dir>  the client files kept between runs (default: <hologram>/cache)
  --only <hulls>     comma-separated hull names, to try a few
  --server <name>    tranquility (default) or singularity
`;

const { values } = parseArgs({
  options: {
    hologram: { type: 'string' },
    out: { type: 'string', default: '.cache/hologram-skins' },
    'cache-dir': { type: 'string' },
    only: { type: 'string' },
    server: { type: 'string', default: 'tranquility' },
  },
});
if (!values.hologram) {
  console.error(USAGE);
  process.exit(1);
}

const pipeline = (name) => import(pathToFileURL(resolve(values.hologram, 'pipeline', name)).href);
const [
  { readHull },
  { readMesh, readAreas },
  { readGr2 },
  { packHull },
  { unpackHull },
  resources,
  sde,
] = await Promise.all([
  pipeline('black.ts'),
  pipeline('mesh.ts'),
  pipeline('gr2.ts'),
  pipeline('pack.ts'),
  pipeline('../src/hull.ts'),
  pipeline('resources.ts'),
  pipeline('sde.ts'),
]);

const cacheDir = values['cache-dir'] ?? join(values.hologram, 'cache');
const sdeDir = join(values.hologram, 'sde');
const build = await sde.localBuild(sdeDir, values.server);
if (build === undefined)
  throw new Error('No SDE yet: run `node pipeline/main.ts download` in the hologram checkout');
const tables = await sde.readTables(await sde.downloadSde(sdeDir, values.server, build));
const typeHulls = sde.typeHulls(tables);
const index = await resources.loadIndex(cacheDir, build);
const open = resources.openResources(cacheDir, index);
const exists = (path) => index.has(path.toLowerCase());

const only = values.only ? new Set(values.only.split(',')) : null;
const types = {};
for (const [typeId, hullName] of typeHulls) {
  if (only && !only.has(hullName)) continue;
  const faction = tables.graphics.get(tables.types.get(typeId).graphicID ?? 0)?.sofFactionName;
  if (faction) types[typeId] = [hullName, faction];
}

function hullAreaRuns(hull, geometry, mesh) {
  const areas = [...(hull.opaqueAreas ?? []), ...(hull.transparentAreas ?? [])];
  if (areas.every((area) => (area.areaType ?? 0) === 0)) return null;
  const marked = areas.toReversed().flatMap((area) => {
    const part = readMesh(geometry, { ...hull, opaqueAreas: [area], transparentAreas: [] });
    return [...part.parts.values()].flat().map((triangle) => ({
      corners: triangle.map((vertex) => part.vertices[vertex].position),
      type: area.areaType ?? 0,
    }));
  });
  const zipped = gunzipSync(packHull(mesh).bytes);
  const shown = unpackHull(
    zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength)
  );
  const found = triangleAreas(marked, hullTriangles(shown), shown.step);
  if (found.every((type) => type === 0)) return null;
  return areaRuns(
    found,
    shown.parts.map((part) => part.triangles)
  );
}

const hulls = {};
const hullParts = {};
const inserts = {};
const engines = {};
const lights = {};
const cones = {};
const hullDecals = {};
const hullAreas = {};
const factionLogos = {};
const decalPicks = {};
const planePicks = {};
const factionColors = {};
const factionPlanes = {};
const sets = new Map();
const problems = [];
for (const hullName of new Set(Object.values(types).map(([hull]) => hull))) {
  try {
    const hullBytes = await open(`res:/dx9/model/spaceobjectfactory/hulls/${hullName}.black`);
    const hull = readHull(hullBytes);
    const geometry = await open(hull.geometryResFilePath);
    const mesh = readMesh(geometry, hull);
    engines[hullName] = readEngines(readGr2, hull, geometry);
    const { centre, size } = hullFrame(hull);
    try {
      const picked = pickCones(readSpotlightSets(hullBytes), centre, size);
      if (picked.length > 0) cones[hullName] = picked;
    } catch (error) {
      problems.push(`${hullName}: its spotlights could not be read (${error.message})`);
    }
    try {
      lights[hullName] = pickLights(readSpriteSets(hullBytes), centre, size);
    } catch (error) {
      lights[hullName] = [];
      problems.push(`${hullName}: its lights could not be read (${error.message})`);
    }
    try {
      const picked = pickPlanes(readPlaneSets(hullBytes), centre, size, hull.sof6 === true);
      if (picked) planePicks[hullName] = picked;
    } catch (error) {
      problems.push(`${hullName}: its plane sets could not be read (${error.message})`);
    }
    try {
      hullDecals[hullName] = { sets: readDecalSets(hullBytes), centre, size };
    } catch (error) {
      problems.push(`${hullName}: its decals could not be read (${error.message})`);
    }
    const { sets: parts, ambiguous } = partSets(
      [...mesh.parts.keys()],
      readAreas(hull).map((area, i) => ({
        normalMap: area.normalMap.toLowerCase(),
        textures: [...(hull.opaqueAreas ?? []), ...(hull.transparentAreas ?? [])][i]?.textures,
      }))
    );
    if (ambiguous)
      problems.push(`${hullName}: an area pair shares a normal map and differs in albedo`);
    if (parts.some((set) => set === null)) {
      problems.push(`${hullName}: a part has no albedo, so it stays unskinned`);
    }
    hullParts[hullName] = parts;
    try {
      const runs = hullAreaRuns(hull, geometry, mesh);
      if (runs) hullAreas[hullName] = runs;
    } catch (error) {
      problems.push(`${hullName}: its areas could not be read (${error.message})`);
    }
  } catch (error) {
    problems.push(`${hullName}: ${error.message}`);
  }
}

async function loadSurface(name) {
  try {
    const parsed = parseMaterial(
      await open(`res:/dx9/model/spaceobjectfactory/materials/${name}.black`)
    );
    if (parsed) return parsed;
    problems.push(`material ${name}: unexpected layout, drawn as plain grey`);
  } catch (error) {
    problems.push(`material ${name}: ${error.message}, drawn as plain grey`);
  }
  return UNKNOWN_SURFACE;
}

const surfaces = new Map();
function readSurface(name) {
  if (!surfaces.has(name)) surfaces.set(name, loadSurface(name));
  return surfaces.get(name);
}

const factions = {};
for (const faction of new Set(Object.values(types).map(([, name]) => name))) {
  try {
    const bytes = await open(`res:/dx9/model/spaceobjectfactory/factions/${faction}.black`);
    const colors = parseFactionColors(bytes);
    factionLogos[faction] = parseFactionLogos(bytes);
    if (colors) factionColors[faction] = colors;
    factionPlanes[faction] = parseFactionPlanes(bytes);
    inserts[faction] = parseResPathInsert(bytes);
    const areas = parseFactionAreas(bytes);
    const area = areas[0];
    if (colors && area) {
      const spotlight = spotlightColors(colors);
      if (!colors[area.glow])
        problems.push(`faction ${faction}: no ${area.glow} colour, so no glow`);
      factions[faction] = {
        ...(spotlight ? { spotlight } : {}),
        glow: colors[area.glow] ?? [0, 0, 0],
        materials: await Promise.all(area.materials.map(readSurface)),
      };
      const used = new Set(
        Object.values(types)
          .filter(([, name]) => name === faction)
          .flatMap(([hull]) => areaTypesOf(hullAreas[hull] ?? []))
      );
      for (const type of used) {
        if (!areas[type]) {
          problems.push(
            `faction ${faction}: no area of type ${type}, so it takes the hull's paint`
          );
          continue;
        }
        factions[faction].areas ??= {};
        factions[faction].areas[type] = {
          glow: colors[areas[type].glow] ?? [0, 0, 0],
          materials: await Promise.all(areas[type].materials.map(readSurface)),
        };
      }
    } else problems.push(`faction ${faction}: no ${colors ? 'materials' : 'colours'}`);
  } catch (error) {
    problems.push(`faction ${faction}: ${error.message}`);
  }
}

for (const [hullName, faction] of Object.values(types)) {
  const hull = hullDecals[hullName];
  const key = `${hullName}__${faction}`;
  if (!hull || key in decalPicks) continue;
  const picked = pickDecals(hull.sets, hull.centre, hull.size, factionLogos[faction] ?? {});
  if (picked.length > 0) decalPicks[key] = picked;
}

for (const [hullName, faction] of Object.values(types)) {
  const parts = hullParts[hullName];
  if (!parts) continue;
  const worn = parts.map((set) => set && factionSet(set, inserts[faction], exists));
  const own = worn.some((set, i) => set !== parts[i]);
  for (const set of worn) if (set) sets.set(set.name, set);
  hulls[own ? `${hullName}__${faction}` : hullName] = worn.map((set) => set?.name ?? null);
}

const out = resolve(values.out);
const raw = join(out, '.raw');
await mkdir(raw, { recursive: true });
const manifest = [];
for (const set of sets.values()) {
  const entry = { name: set.name };
  for (const key of SET_MAPS) {
    entry[key] = null;
    if (!set[key]) continue;
    try {
      const file = join(raw, `${set.name}_${key}.dds`);
      await writeFile(file, await open(set[key]));
      entry[key] = file;
    } catch (error) {
      problems.push(`${set.name} ${key}: ${error.message}`);
    }
  }
  manifest.push(entry);
}
await writeFile(join(raw, 'manifest.json'), JSON.stringify(manifest));
const decalManifest = [];
const decalFiles = new Map();
const decalPath = async (resPath) => {
  if (!decalFiles.has(resPath)) {
    const file = join(raw, `decal_${decalFiles.size}.dds`);
    await writeFile(file, await open(resPath));
    decalFiles.set(resPath, file);
  }
  return decalFiles.get(resPath);
};
for (const [hullName, picked] of Object.entries(decalPicks)) {
  try {
    const items = [];
    for (const { albedo, mask, fresnel } of picked)
      items.push({
        albedo: await decalPath(albedo),
        mask: await decalPath(mask),
        fresnel: fresnel ? await decalPath(fresnel).catch(() => null) : null,
      });
    decalManifest.push({ name: hullName, items });
  } catch (error) {
    delete decalPicks[hullName];
    problems.push(`${hullName}: its decal textures could not be read (${error.message})`);
  }
}
await writeFile(join(raw, 'decals.json'), JSON.stringify(decalManifest));
const planeManifest = [];
for (const resPath of planeTextures(Object.values(planePicks))) {
  try {
    const file = join(raw, `plane_${planeManifest.length}.dds`);
    await writeFile(file, await open(resPath));
    planeManifest.push({ name: planeFileName(resPath), resPath, file });
  } catch (error) {
    problems.push(`plane texture ${resPath}: ${error.message}`);
  }
}
await writeFile(join(raw, 'planes.json'), JSON.stringify(planeManifest));
execFileSync(
  'uv',
  [
    'run',
    '--quiet',
    '--with',
    'texture2ddecoder',
    '--with',
    'pillow',
    '--with',
    'numpy',
    join(dirname(fileURLToPath(import.meta.url)), 'convert.py'),
    join(raw, 'manifest.json'),
    join(out, 'sets'),
    join(raw, 'decals.json'),
    join(out, 'decals'),
    join(raw, 'planes.json'),
    join(out, 'planes'),
  ],
  { stdio: ['ignore', 'ignore', 'inherit'], maxBuffer: 2 ** 28 }
);

const hashed = new Map();
const normals = {};
const surfaceFiles = {};
for (const { name } of manifest) {
  const file = join(out, 'sets', `${name}.webp`);
  const hash = createHash('md5')
    .update(await readFile(file))
    .digest('hex')
    .slice(0, 8);
  await rename(file, join(out, 'sets', `${name}.${hash}.webp`));
  hashed.set(name, `${name}.${hash}`);
  for (const [suffix, files] of [
    ['n', normals],
    ['s', surfaceFiles],
  ]) {
    const extra = join(out, 'sets', `${name}.${suffix}.webp`);
    if (!existsSync(extra)) continue;
    const extraHash = createHash('md5')
      .update(await readFile(extra))
      .digest('hex')
      .slice(0, 8);
    await rename(extra, join(out, 'sets', `${name}.${extraHash}.${suffix}.webp`));
    files[`${name}.${hash}`] = `${name}.${extraHash}.${suffix}`;
  }
}
const decalEntries = {};
for (const { name } of decalManifest) {
  const file = join(out, 'decals', `${name}.webp`);
  if (!existsSync(file)) {
    problems.push(`${name}: its decal atlas could not be built`);
    continue;
  }
  const hash = createHash('md5')
    .update(await readFile(file))
    .digest('hex')
    .slice(0, 8);
  await rename(file, join(out, 'decals', `${name}.${hash}.webp`));
  decalEntries[name] = {
    file: `${name}.${hash}`,
    items: decalPicks[name].map(({ rows, axis }) => ({ rows, axis })),
  };
}
const planeFiles = new Map();
for (const { name, resPath } of planeManifest) {
  const file = join(out, 'planes', `${name}.webp`);
  if (!existsSync(file)) {
    problems.push(`plane texture ${resPath}: it could not be converted`);
    continue;
  }
  const hash = createHash('md5')
    .update(await readFile(file))
    .digest('hex')
    .slice(0, 8);
  await rename(file, join(out, 'planes', `${name}.${hash}.webp`));
  planeFiles.set(resPath, `${name}.${hash}`);
}
const planes = {};
const planeColors = {};
for (const [hullName, { sets: picked }] of Object.entries(planePicks)) {
  const drawn = picked
    .filter((set) => set.maps.every((resPath) => planeFiles.has(resPath)))
    .map((set) => ({ ...set, maps: set.maps.map((resPath) => planeFiles.get(resPath)) }));
  if (drawn.length < picked.length)
    problems.push(`${hullName}: a plane set lacks a texture, so it is not drawn`);
  if (drawn.length > 0) planes[hullName] = drawn;
}
for (const [hullName, faction] of Object.values(types)) {
  if (!planes[hullName] || !factionColors[faction]) continue;
  planeColors[`${hullName}__${faction}`] = planeTints(
    planePicks[hullName].tints,
    factionColors[faction],
    factionPlanes[faction] ?? {}
  );
}
for (const [hull, parts] of Object.entries(hulls)) {
  hulls[hull] = parts.map((name) => (name === null ? null : (hashed.get(name) ?? null)));
}
await rm(raw, { recursive: true, force: true });

await writeFile(
  join(out, 'skins.json'),
  JSON.stringify({
    build,
    types,
    hulls,
    engines,
    lights,
    cones,
    normals,
    surfaces: surfaceFiles,
    areas: hullAreas,
    decals: decalEntries,
    planes,
    planeTints: planeColors,
    factions,
  })
);
console.log(
  `${Object.keys(types).length} types, ${Object.keys(hulls).length} hulls, ${sets.size} texture sets, ${Object.keys(factions).length} factions`
);
for (const problem of problems) console.warn(problem);
