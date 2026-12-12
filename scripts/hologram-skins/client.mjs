import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import { CACHE_DIR } from '../lib/bakeConstants.mjs';
import { readCcpStaticDataFiles } from '../lib/ccpStaticData.mjs';
import { USER_AGENT } from '../lib/constants.mjs';
import { fetchBytes, fetchResfileIndex } from '../lib/shipSilhouettes.mjs';

const RESOURCES_ORIGIN = 'https://resources.eveonline.com';
const HULL_CATEGORIES = [6, 22, 65];
const CONTAINER_GROUPS = [12, 340, 448, 649];

export async function openClient(cacheDir) {
  const { build, index } = await fetchResfileIndex(USER_AGENT);
  const open = async (resource) => {
    const entry = index.get(resource.toLowerCase());
    if (entry === undefined) throw new Error(`${resource}: not in the resource index`);
    const file = join(cacheDir, 'res', entry.cdnPath);
    if (!file.startsWith(join(cacheDir, 'res') + sep))
      throw new Error(`${resource}: its CDN path leaves the cache`);
    const cached = await readFile(file).catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (cached) return cached;
    const bytes = await fetchBytes(`${RESOURCES_ORIGIN}/${entry.cdnPath}`, USER_AGENT);
    if (createHash('md5').update(bytes).digest('hex') !== entry.md5)
      throw new Error(`${resource}: checksum mismatch`);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(`${file}.part`, bytes);
    await rename(`${file}.part`, file);
    return bytes;
  };
  return { build, open, exists: (resource) => index.has(resource.toLowerCase()) };
}

const rows = (text) =>
  new Map(
    text
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line))
      .map((row) => [row._key, row])
  );

export async function readHullTables() {
  const files = await readCcpStaticDataFiles(
    CACHE_DIR,
    ['types.jsonl', 'groups.jsonl', 'graphics.jsonl'],
    USER_AGENT
  );
  return {
    types: rows(files['types.jsonl']),
    groups: rows(files['groups.jsonl']),
    graphics: rows(files['graphics.jsonl']),
  };
}

export function hullTypes({ types, groups, graphics }) {
  const hulls = new Map();
  for (const [id, { groupID, graphicID, published }] of types) {
    const hull = graphics.get(graphicID ?? 0)?.sofHullName;
    const category = groups.get(groupID)?.categoryID;
    const isHull = CONTAINER_GROUPS.includes(groupID) || HULL_CATEGORIES.includes(category);
    if (published && isHull && hull !== undefined) hulls.set(id, hull);
  }
  return hulls;
}
