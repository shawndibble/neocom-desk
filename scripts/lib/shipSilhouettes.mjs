import { createHash } from 'node:crypto';
import { access, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { runPool } from '../../functions/src/asyncPool.ts';

const BINARIES_ORIGIN = 'https://binaries.eveonline.com';
const RESOURCES_ORIGIN = 'https://resources.eveonline.com';
const CLIENT_MANIFEST = `${BINARIES_ORIGIN}/eveclient_TQ.json`;
const FETCH_TIMEOUT_MS = 60_000;
const FETCH_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = 2_000;
const DOWNLOAD_CONCURRENCY = 8;
const SAFE_HULL_NAME = /^[a-z0-9_]+$/;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

export function silhouetteResPath(graphic) {
  const folder = graphic?.iconFolder;
  const hull = graphic?.sofHullName;
  if (!folder || !hull) return null;
  const dir = folder.replaceAll('\\', '/').replace(/\/+$/, '');
  return `${dir}/${hull}_isis.png`.toLowerCase();
}

export function parseResfileIndex(text) {
  const index = new Map();
  for (const line of text.split('\n')) {
    const [path, cdnPath, md5] = line.trim().split(',');
    if (path && cdnPath && md5) index.set(path.toLowerCase(), { cdnPath, md5 });
  }
  return index;
}

export function resfileIndexCdnPath(appIndexText) {
  const row = appIndexText
    .split('\n')
    .map((line) => line.trim().split(','))
    .find(([path]) => path === 'app:/resfileindex.txt');
  if (!row?.[1]) throw new Error('The EVE client lists no app:/resfileindex.txt');
  return row[1];
}

export function planShipSilhouettes(ships, ccpTypes, graphics, resIndex) {
  const graphicByType = new Map(ccpTypes.map((t) => [t._key, t.graphicID]));
  const graphicById = new Map(graphics.map((g) => [g._key, g]));
  const files = new Map();
  const missing = [];
  const planned = ships.map((ship) => {
    const graphic = graphicById.get(graphicByType.get(ship.typeID));
    const hull = graphic?.sofHullName?.toLowerCase();
    const entry = resIndex.get(silhouetteResPath(graphic));
    if (!entry || !SAFE_HULL_NAME.test(hull) || !/^[0-9a-f]{8,}$/.test(entry.md5)) {
      missing.push(ship);
      return ship;
    }
    const silhouette = `${hull}.${entry.md5.slice(0, 8)}`;
    files.set(silhouette, entry);
    return { ...ship, silhouette };
  });
  return { ships: planned, files, missing };
}

export async function fetchBytes(url, userAgent) {
  let lastErr;
  for (let attempt = 1; attempt <= FETCH_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': userAgent },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastErr = err;
      if (attempt < FETCH_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, RETRY_BACKOFF_MS * attempt));
      }
    }
  }
  throw lastErr;
}

function unpacked(bytes) {
  return bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes;
}

export async function fetchResfileIndex(userAgent) {
  const { build } = JSON.parse(await fetchBytes(CLIENT_MANIFEST, userAgent));
  if (!/^\d+$/.test(String(build))) throw new Error(`${CLIENT_MANIFEST} names no client build`);
  const appIndex = await fetchBytes(`${BINARIES_ORIGIN}/eveonline_${build}.txt`, userAgent);
  const cdnPath = resfileIndexCdnPath(unpacked(appIndex).toString('utf8'));
  const resIndex = await fetchBytes(`${BINARIES_ORIGIN}/${cdnPath}`, userAgent);
  return { build: Number(build), index: parseResfileIndex(unpacked(resIndex).toString('utf8')) };
}

async function exists(path) {
  return access(path).then(
    () => true,
    () => false
  );
}

async function downloadSilhouette(silhouette, { cdnPath, md5 }, outDir, userAgent) {
  const path = join(outDir, `${silhouette}.png`);
  if (await exists(path)) return;
  const png = unpacked(await fetchBytes(`${RESOURCES_ORIGIN}/${cdnPath}`, userAgent));
  const hash = createHash('md5').update(png).digest('hex');
  if (hash !== md5 || !png.subarray(0, 4).equals(PNG_SIGNATURE)) {
    throw new Error(`Ship silhouette ${silhouette} (${cdnPath}) is not the PNG the index lists`);
  }
  await writeFile(path, png);
}

export async function writeShipSilhouettes({ plan, outDir, userAgent, minShare }) {
  const covered = plan.ships.length - plan.missing.length;
  if (covered < plan.ships.length * minShare) {
    throw new Error(
      `Only ${covered} of ${plan.ships.length} Ship Tree hulls have an in-game silhouette: the lookup broke`
    );
  }
  await mkdir(outDir, { recursive: true });
  await runPool([...plan.files], DOWNLOAD_CONCURRENCY, ([silhouette, entry]) =>
    downloadSilhouette(silhouette, entry, outDir, userAgent)
  );
  for (const name of await readdir(outDir)) {
    if (!plan.files.has(name.replace(/\.png$/, ''))) await rm(join(outDir, name));
  }
}

export async function bakeShipSilhouettes({
  ships,
  ccpTypes,
  graphics,
  userAgent,
  outDir,
  minShare,
}) {
  const { build, index } = await fetchResfileIndex(userAgent);
  const plan = planShipSilhouettes(ships, ccpTypes, graphics, index);
  console.log(
    `Ship silhouettes (client build ${build}): ${plan.ships.length - plan.missing.length} of ${plan.ships.length} hulls, ${plan.files.size} files`
  );
  for (const ship of plan.missing)
    console.log(`  no silhouette: ${ship.typeID} ${ship.name ?? ''}`);
  await writeShipSilhouettes({ plan, outDir, userAgent, minShare });
  return plan.ships;
}
