import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { readDecalSets, readSpotlightSets, readSpriteSets } from './blackLights.mjs';
import { hullFrame, readEngines } from './boosters.mjs';
import {
  pickDecals,
  pickCones,
  pickLights,
  parseFactionColors,
  parseFactionLogos,
  parseFactionMaterials,
  parseMaterial,
  surfaceFromMaterial,
  surfaceOf,
  tintBaseMetals,
  partSets,
} from '../lib/hologramSkins.mjs';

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
const [{ readHull }, { readMesh, readAreas }, { readGr2 }, resources, sde] = await Promise.all([
  pipeline('black.ts'),
  pipeline('mesh.ts'),
  pipeline('gr2.ts'),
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
const open = resources.openResources(cacheDir, await resources.loadIndex(cacheDir, build));

const only = values.only ? new Set(values.only.split(',')) : null;
const types = {};
for (const [typeId, hullName] of typeHulls) {
  if (only && !only.has(hullName)) continue;
  const faction = tables.graphics.get(tables.types.get(typeId).graphicID ?? 0)?.sofFactionName;
  if (faction) types[typeId] = [hullName, faction];
}

const hulls = {};
const engines = {};
const lights = {};
const cones = {};
const hullDecals = {};
const factionLogos = {};
const decalPicks = {};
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
    for (const set of parts) if (set) sets.set(set.name, set);
    hulls[hullName] = parts.map((set) => set?.name ?? null);
  } catch (error) {
    problems.push(`${hullName}: ${error.message}`);
  }
}

const surfaces = new Map();
async function readSurface(name) {
  if (!surfaces.has(name)) {
    let surface = surfaceOf(name);
    try {
      const parsed = parseMaterial(
        name,
        await open(`res:/dx9/model/spaceobjectfactory/materials/${name}.black`)
      );
      if (parsed) surface = surfaceFromMaterial(parsed);
      else problems.push(`material ${name}: unexpected layout, guessed from its name`);
    } catch (error) {
      problems.push(`material ${name}: ${error.message}, guessed from its name`);
    }
    surfaces.set(name, surface);
  }
  return surfaces.get(name);
}

const factions = {};
for (const faction of new Set(Object.values(types).map(([, name]) => name))) {
  try {
    const bytes = await open(`res:/dx9/model/spaceobjectfactory/factions/${faction}.black`);
    const colors = parseFactionColors(bytes);
    factionLogos[faction] = parseFactionLogos(bytes);
    const materials = parseFactionMaterials(bytes);
    if (colors) {
      factions[faction] = {
        ...colors,
        materials: tintBaseMetals(
          faction,
          await Promise.all((materials ?? []).map(readSurface)),
          colors.primary
        ),
      };
    } else problems.push(`faction ${faction}: no colours`);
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

const out = resolve(values.out);
const raw = join(out, '.raw');
await mkdir(raw, { recursive: true });
const manifest = [];
for (const set of sets.values()) {
  const entry = { name: set.name };
  for (const key of ['albedo', 'material', 'roughness', 'glow', 'normal']) {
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
  ],
  { stdio: ['ignore', 'ignore', 'inherit'], maxBuffer: 2 ** 28 }
);

const hashed = new Map();
const normals = {};
for (const { name } of manifest) {
  const file = join(out, 'sets', `${name}.webp`);
  const hash = createHash('md5')
    .update(await readFile(file))
    .digest('hex')
    .slice(0, 8);
  await rename(file, join(out, 'sets', `${name}.${hash}.webp`));
  hashed.set(name, `${name}.${hash}`);
  const normalFile = join(out, 'sets', `${name}.n.webp`);
  if (existsSync(normalFile)) {
    const normalHash = createHash('md5')
      .update(await readFile(normalFile))
      .digest('hex')
      .slice(0, 8);
    await rename(normalFile, join(out, 'sets', `${name}.${normalHash}.n.webp`));
    normals[`${name}.${hash}`] = `${name}.${normalHash}.n`;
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
    decals: decalEntries,
    factions,
  })
);
console.log(
  `${Object.keys(types).length} types, ${Object.keys(hulls).length} hulls, ${sets.size} texture sets, ${Object.keys(factions).length} factions`
);
for (const problem of problems) console.warn(problem);
