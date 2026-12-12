import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';
import {
  parseHull,
  readChildSets,
  readHazeSets,
  readLocatorSets,
  readControllers,
  readDecalSets,
  readPlaneSets,
  readSpotlightSets,
  readSpriteSets,
} from './blackLights.mjs';
import { hullFrame, readEngines } from './boosters.mjs';
import { createEffectReader } from './effects.mjs';
import { createGr2Reader } from './gr2.mjs';
import { openClient, readHullTables, typeHulls as hullsOfTypes } from './client.mjs';
import { readAreas, readMesh } from './mesh.mjs';
import { unpackBitKnit2 } from './vendor/bitknit2.mjs';
import { unpackOodle1 } from './vendor/oodle1.mjs';
import { packHull } from '../lib/hologramHull.mjs';
import { unpackHull } from '../../src/features/fittings/ring/hologram/hull.ts';
import { createLoopReader, readSpins } from './spins.mjs';
import {
  factionSet,
  parseResPathInsert,
  pickDecals,
  pickCones,
  coneBones,
  pickLights,
  lightBones,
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
  planeEntries,
  planeFileName,
  planeTextures,
} from '../lib/hologramPlanes.mjs';
import {
  effectEntries,
  effectMeshes,
  effectTextures,
  listed,
  pickEffects,
  parseFactionGroups,
} from '../lib/hologramEffects.mjs';
import { pickPointLights, unflownProblems } from '../lib/hologramPointLights.mjs';
import {
  pickSmartLights,
  smartLightEntries,
  smartLightMeshes,
} from '../lib/hologramSmartLights.mjs';
import { MAX_GLOW_PAIRS, MAX_GLOWS, pickGlows } from '../lib/hologramGlows.mjs';
import { occlusionRows, vertexOcclusion } from '../lib/hologramOcclusion.mjs';
import { restPlaced } from '../lib/hologramMoves.mjs';
import { dropFloatingPieces } from '../../src/features/fittings/ring/hologram/floatingPieces.ts';

const USAGE = `Usage: node scripts/hologram-skins/build.mjs [options]

  --out <dir>        where the hulls and skins go (default: .cache/hologram-skins)
  --cache-dir <dir>  the client files kept between runs (default: .cache/hologram-client)
  --only <hulls>     comma-separated hull names, to try a few
`;

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: '.cache/hologram-skins' },
    'cache-dir': { type: 'string', default: '.cache/hologram-client' },
    only: { type: 'string' },
    help: { type: 'boolean', default: false },
  },
});
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

const { build, open, exists } = await openClient(resolve(values['cache-dir']));
const tables = await readHullTables();
const typeHulls = hullsOfTypes(tables);
const readGr2 = createGr2Reader({ unpackBitKnit2, unpackOodle1 });
const playedLoops = createLoopReader(open, exists);
const effectReader = createEffectReader(open, readGr2);

const out = resolve(values.out);
await Promise.all(
  ['hulls', 'normals'].map((folder) => rm(join(out, folder), { recursive: true, force: true }))
);

async function savedFile(folder, name, bytes, extension) {
  const hash = createHash('md5').update(bytes).digest('hex').slice(0, 8);
  await mkdir(join(out, folder), { recursive: true });
  await writeFile(join(out, folder, `${name}.${hash}.${extension}`), bytes);
  return `${name}.${hash}`;
}

const only = values.only ? new Set(values.only.split(',')) : null;
const shipTypes = {};
const types = {};
for (const [typeId, hullName] of typeHulls) {
  if (only && !only.has(hullName)) continue;
  shipTypes[typeId] = hullName;
  const faction = tables.graphics.get(tables.types.get(typeId).graphicID ?? 0)?.sofFactionName;
  if (faction) types[typeId] = [hullName, faction];
}

const once = (read) => {
  let value;
  return () => (value ??= read());
};

function shownHull(packed) {
  const zipped = gunzipSync(packed.bytes);
  return unpackHull(zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength));
}

function hullAreaRuns(hull, file, show) {
  const areas = [...(hull.opaqueAreas ?? []), ...(hull.transparentAreas ?? [])];
  if (areas.every((area) => (area.areaType ?? 0) === 0)) return null;
  const marked = areas.toReversed().flatMap((area) => {
    const part = readMesh(file(), { ...hull, opaqueAreas: [area], transparentAreas: [] });
    return [...part.parts.values()].flat().map((triangle) => ({
      corners: triangle.map((vertex) => part.vertices[vertex].position),
      type: area.areaType ?? 0,
    }));
  });
  const shown = show();
  const found = triangleAreas(marked, hullTriangles(shown), shown.step);
  if (found.every((type) => type === 0)) return null;
  return areaRuns(
    found,
    shown.parts.map((part) => part.triangles)
  );
}

const hulls = {};
const shipHulls = {};
const hullParts = {};
const inserts = {};
const engines = {};
const lights = {};
const cones = {};
const hullDecals = {};
const hullAreas = {};
const hullOcclusion = {};
const hullSpins = {};
const hullMoves = {};
let loopedHulls = 0;
let otherwiseMoving = 0;
let heldBones = 0;
const factionLogos = {};
const decalPicks = {};
const planePicks = {};
const factionColors = {};
const factionPlanes = {};
const effectPicks = {};
const smartPicks = {};
const POINT_LIGHTS_OFF = ['angdn1_t1', 'afaux1_t1', 'mfaux1_t1', 'mca1_t1', 'gca1_t1'];
const lightPicks = {};
const GLOW_DECALS_OFF = [];
const glowPicks = {};
const glowsDropped = [];
const glowsMirrored = [];
const factionGroups = {};
const sets = new Map();
const problems = [];
for (const hullName of new Set(Object.values(shipTypes))) {
  try {
    const hullBytes = await open(`res:/dx9/model/spaceobjectfactory/hulls/${hullName}.black`);
    const hull = parseHull(hullBytes);
    const geometry = await open(hull.geometryResFilePath);
    const file = once(() => readGr2(geometry));
    const mesh = readMesh(file(), hull);
    const packed = packHull(mesh);
    const shown = once(() => shownHull(packed));
    const sof = () => hull;
    shipHulls[hullName] = {
      mesh: await savedFile('hulls', hullName, packed.bytes, 'hull'),
      normalMaps: packed.normalMaps,
    };
    engines[hullName] = readEngines(file, hull, sof());
    const { centre, size } = hullFrame(hull);
    try {
      const picked = pickCones(readSpotlightSets(sof()), centre, size);
      if (picked.length > 0) cones[hullName] = picked;
    } catch (error) {
      problems.push(`${hullName}: its spotlights could not be read (${error.message})`);
    }
    try {
      lights[hullName] = pickLights(readSpriteSets(sof()), centre, size);
    } catch (error) {
      lights[hullName] = [];
      problems.push(`${hullName}: its lights could not be read (${error.message})`);
    }
    try {
      const picked = pickPlanes(readPlaneSets(sof()), centre, size, hull.sof6 === true);
      if (picked.sets.length > 0) planePicks[hullName] = picked;
      if (picked.unreadable > 0)
        problems.push(`${hullName}: ${picked.unreadable} plane sets/items could not be read`);
      if (picked.unmapped > 0)
        problems.push(
          `${hullName}: ${picked.unmapped} plane sets name no texture, so are not drawn`
        );
    } catch (error) {
      problems.push(`${hullName}: its plane sets could not be read (${error.message})`);
    }
    try {
      hullDecals[hullName] = { sets: readDecalSets(sof()), centre, size };
      if (!GLOW_DECALS_OFF.includes(hullName)) {
        const picked = pickGlows(hullDecals[hullName].sets, centre, size);
        if (picked.sets.length > 0) glowPicks[hullName] = picked;
        if (picked.dropped > 0) glowsDropped.push(hullName);
        if (picked.mirrored > 0) glowsMirrored.push(hullName);
      }
    } catch (error) {
      problems.push(`${hullName}: its decals could not be read (${error.message})`);
    }
    const { sets: parts, ambiguous } = partSets(
      packed.normalMaps,
      readAreas(hull).map((area, i) => ({
        normalMap: area.normalMap.toLowerCase(),
        textures: [...(hull.opaqueAreas ?? []), ...(hull.transparentAreas ?? [])][i]?.textures,
      }))
    );
    if (parts.length !== shown().parts.length)
      problems.push(
        `${hullName}: the skin lists ${parts.length} parts, the hull has ${shown().parts.length}`
      );
    if (ambiguous)
      problems.push(`${hullName}: an area pair shares a normal map and differs in albedo`);
    if (parts.some((set) => set === null)) {
      problems.push(`${hullName}: a part has no albedo, so it stays unskinned`);
    }
    hullParts[hullName] = parts;
    try {
      const runs = hullAreaRuns(hull, file, shown);
      if (runs) hullAreas[hullName] = runs;
    } catch (error) {
      problems.push(`${hullName}: its areas could not be read (${error.message})`);
    }
    try {
      const sets = readChildSets(sof());
      if (sets.length > 0) {
        effectPicks[hullName] = { sets, controllers: readControllers(sof()), centre, size };
        smartPicks[hullName] = { sets, locatorSets: readLocatorSets(sof()), centre, size };
      }
    } catch (error) {
      problems.push(`${hullName}: its effects could not be read (${error.message})`);
    }
    if (!POINT_LIGHTS_OFF.includes(hullName)) {
      try {
        lightPicks[hullName] = {
          sets: readChildSets(sof()),
          haze: readHazeSets(hullBytes),
          controllers: readControllers(sof()),
          centre,
          size,
        };
      } catch (error) {
        problems.push(`${hullName}: its point lights could not be read (${error.message})`);
      }
    }
    let moves = null;
    try {
      const played = await playedLoops(readControllers(sof()));
      for (const path of played.missing)
        problems.push(`${hullName}: its controller ${path} is not among the client's files`);
      const spins = readSpins({
        file,
        hull,
        played,
        mesh,
        shown,
        attached: coneBones(readSpotlightSets(sof())),
        lights: lightBones(readSpriteSets(sof())),
      });
      heldBones += spins.held;
      if (spins.entry) hullSpins[hullName] = spins.entry;
      moves = spins.moves.entry;
      if (moves) hullMoves[hullName] = moves;
      if (spins.moves.looped > 0) loopedHulls += 1;
      if (spins.refused && !spins.moves.entry) otherwiseMoving += 1;
      if (spins.problem)
        problems.push(`${hullName}: its turning parts stay still (${spins.problem})`);
      const unmoved = spins.moves.problem ?? spins.moves.refused;
      if (unmoved)
        problems.push(`${hullName}: its idle pose and moving parts stay as bound (${unmoved})`);
      for (const note of spins.moves.notes) problems.push(`${hullName}: ${note}`);
    } catch (error) {
      problems.push(`${hullName}: its turning parts could not be read (${error.message})`);
    }
    try {
      const whole = shown();
      const drawn = moves ? whole : dropFloatingPieces(whole);
      hullOcclusion[hullName] = vertexOcclusion(
        { ...drawn, vertexData: restPlaced(moves, whole.vertexData) },
        whole.step
      );
    } catch (error) {
      problems.push(`${hullName}: its recesses could not be shaded (${error.message})`);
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
    factionGroups[faction] = parseFactionGroups(bytes);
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
async function textureManifest(kind, paths) {
  const listed = [];
  for (const resPath of paths) {
    try {
      const file = join(raw, `${kind}_${listed.length}.dds`);
      await writeFile(file, await open(resPath));
      listed.push({ name: planeFileName(resPath), resPath, file });
    } catch (error) {
      problems.push(`${kind} texture ${resPath}: ${error.message}`);
    }
  }
  await writeFile(join(raw, `${kind}s.json`), JSON.stringify(listed));
  return listed;
}

async function textureFiles(kind, listed) {
  const files = new Map();
  for (const { name, resPath } of listed) {
    if (!existsSync(join(out, `${kind}s`, `${name}.webp`))) {
      problems.push(`${kind} texture ${resPath}: it could not be converted`);
      continue;
    }
    files.set(resPath, await hashedFile(`${kind}s`, name));
  }
  return files;
}

const planeManifest = await textureManifest(
  'plane',
  planeTextures([...Object.values(planePicks), ...Object.values(glowPicks)])
);
const normalMapManifest = [];
for (const resPath of new Set(Object.values(shipHulls).flatMap((hull) => hull.normalMaps))) {
  try {
    const file = join(raw, `normal_${normalMapManifest.length}.dds`);
    await writeFile(file, await open(resPath));
    normalMapManifest.push({ name: planeFileName(resPath), resPath, file });
  } catch (error) {
    problems.push(`hull normal map ${resPath}: ${error.message}`);
  }
}
await writeFile(join(raw, 'normals.json'), JSON.stringify(normalMapManifest));
const occlusionManifest = [];
for (const [name, open] of Object.entries(hullOcclusion)) {
  const { wide, high, bytes } = occlusionRows(open);
  const file = join(raw, `occlusion_${occlusionManifest.length}.bin`);
  await writeFile(file, bytes);
  occlusionManifest.push({ name, file, wide, high });
}
await writeFile(join(raw, 'occlusion.json'), JSON.stringify(occlusionManifest));
await rm(join(out, 'occlusion'), { recursive: true, force: true });
const { picked: effectDraws, problems: effectPickProblems } = await pickEffects({
  reader: effectReader,
  picks: effectPicks,
  types: Object.values(types),
  factionGroups,
  pointLit: Object.keys(lightPicks),
});
problems.push(...effectPickProblems);
const { pointLights, problems: pointLightProblems } = await pickPointLights({
  reader: effectReader,
  picks: lightPicks,
  types: Object.values(types),
  factionGroups,
  factionColors,
});
problems.push(...pointLightProblems);
if (glowsDropped.length > 0)
  problems.push(
    `glow decals left out on ${listed(glowsDropped)}: the faintest, past the ${MAX_GLOWS} decals and ${MAX_GLOW_PAIRS} pairs of textures a hull may carry`
  );
if (glowsMirrored.length > 0)
  problems.push(
    `glow decals left out on ${listed(glowsMirrored)}: they sit in a mirrored box, so they are not drawn`
  );
const flownHulls = new Set(typeHulls.values());
problems.push(
  ...unflownProblems('point lights', POINT_LIGHTS_OFF, flownHulls),
  ...unflownProblems('glow decals', GLOW_DECALS_OFF, flownHulls)
);
const { picked: smartPicked, problems: smartPickProblems } = await pickSmartLights({
  reader: effectReader,
  picks: smartPicks,
  types: Object.values(types),
  factionGroups,
  factionColors,
});
problems.push(...smartPickProblems);
const smartParts = smartLightMeshes(smartPicked);
const drawnEffects = Object.values(effectDraws).flatMap((pick) =>
  pick.sets.map((set) => set.draws)
);
const effectGeometry = new Map();
for (const path of new Set([...effectMeshes(drawnEffects), ...smartParts.meshes])) {
  try {
    effectGeometry.set(path, await effectReader.mesh(path));
  } catch (error) {
    problems.push(`effect mesh ${path}: ${error.message}`);
  }
}
const effectManifest = await textureManifest('effect', [
  ...new Set([...effectTextures(drawnEffects), ...smartParts.textures]),
]);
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
    join(raw, 'effects.json'),
    join(out, 'effects'),
    join(raw, 'occlusion.json'),
    join(out, 'occlusion'),
    join(raw, 'normals.json'),
    join(out, 'normals'),
  ],
  { stdio: ['ignore', 'ignore', 'inherit'], maxBuffer: 2 ** 28 }
);

async function hashedFile(folder, name, suffix = '') {
  const file = join(out, folder, `${name}${suffix}.webp`);
  const hash = createHash('md5')
    .update(await readFile(file))
    .digest('hex')
    .slice(0, 8);
  await rename(file, join(out, folder, `${name}.${hash}${suffix}.webp`));
  return `${name}.${hash}${suffix}`;
}

const hashed = new Map();
const normals = {};
const surfaceFiles = {};
for (const { name } of manifest) {
  const set = await hashedFile('sets', name);
  hashed.set(name, set);
  for (const [suffix, files] of [
    ['n', normals],
    ['s', surfaceFiles],
  ]) {
    if (!existsSync(join(out, 'sets', `${name}.${suffix}.webp`))) continue;
    files[set] = await hashedFile('sets', name, `.${suffix}`);
  }
}
const decalEntries = {};
for (const { name } of decalManifest) {
  if (!existsSync(join(out, 'decals', `${name}.webp`))) {
    problems.push(`${name}: its decal atlas could not be built`);
    continue;
  }
  decalEntries[name] = {
    file: await hashedFile('decals', name),
    items: decalPicks[name].map(({ rows, axis }) => ({ rows, axis })),
  };
}
const planeFiles = await textureFiles('plane', planeManifest);
const {
  planes,
  tints: planeColors,
  problems: planeProblems,
} = planeEntries(planePicks, planeFiles, Object.values(types), factionColors, factionPlanes);
problems.push(...planeProblems);
const {
  planes: glows,
  tints: glowTints,
  problems: glowProblems,
} = planeEntries(glowPicks, planeFiles, Object.values(types), factionColors, {}, 'glow decal');
problems.push(...glowProblems);
const effectFiles = await textureFiles('effect', effectManifest);
const {
  effects,
  carried: effectVertices,
  problems: effectProblems,
} = effectEntries(effectDraws, effectGeometry, effectFiles, Object.values(types), factionGroups);
problems.push(...effectProblems);
const { smartLights, problems: smartLightProblems } = smartLightEntries(
  smartPicked,
  effectGeometry,
  effectFiles,
  effectVertices
);
problems.push(...smartLightProblems);
const occlusion = {};
for (const { name } of occlusionManifest) {
  if (!existsSync(join(out, 'occlusion', `${name}.webp`))) {
    problems.push(`${name}: its recess shading could not be written`);
    continue;
  }
  occlusion[name] = {
    file: await hashedFile('occlusion', name),
    vertices: hullOcclusion[name].length,
  };
}
const normalMapFiles = await textureFiles('normal', normalMapManifest);
for (const [hullName, ship] of Object.entries(shipHulls)) {
  const normalMaps = ship.normalMaps.map((resPath) => normalMapFiles.get(resPath));
  if (normalMaps.includes(undefined)) {
    problems.push(`${hullName}: a normal map could not be converted, so it has no hologram`);
    delete shipHulls[hullName];
  } else ship.normalMaps = normalMaps;
}
for (const [typeId, hullName] of Object.entries(shipTypes))
  if (!shipHulls[hullName]) delete shipTypes[typeId];
for (const [hull, parts] of Object.entries(hulls)) {
  hulls[hull] = parts.map((name) => (name === null ? null : (hashed.get(name) ?? null)));
}
await rm(raw, { recursive: true, force: true });

await writeFile(
  join(out, 'ships.json'),
  JSON.stringify({ build, types: shipTypes, hulls: shipHulls })
);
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
    spins: hullSpins,
    moves: hullMoves,
    decals: decalEntries,
    planes,
    planeTints: planeColors,
    glows,
    glowTints,
    effects,
    pointLights,
    smartLights,
    occlusion,
    factions,
  })
);
console.log(
  `${Object.keys(types).length} types, ${Object.keys(hulls).length} hulls, ${sets.size} texture sets, ${Object.keys(factions).length} factions`
);
console.log(
  `${Object.keys(hullSpins).length} hulls with turning parts, ${Object.keys(hullMoves).length} hulls with an idle pose or keyed parts (${loopedHulls} of them moving), ${otherwiseMoving} more whose parts move another way and stay still, ${heldBones} turning bones held still for what is attached to them`
);
for (const problem of problems) console.warn(problem);
