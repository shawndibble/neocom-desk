import hologramDatUrl from '@eveshipfit/hologram/dist/hologram.dat?url';
import { registerTestReset } from '@/lib/testResets';
import type { SkinIndex } from './skin';
import { HOLOGRAM_CACHE, HOLOGRAM_INDEX_CACHE, HOLOGRAM_SKINS_URL } from './skinsUrl';

export const SHIP_MODEL_BYTES = 370_000_000;

const SKINS_INDEX_URL = `${HOLOGRAM_SKINS_URL}skins.json`;

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return (await response.json()) as T;
}

async function readShipModelUrls(): Promise<string[]> {
  const base = import.meta.env.BASE_URL;
  const hullIndexUrl = `${base}hologram-files.json`;
  const [skins, hullFiles] = await Promise.all([
    fetchJson<Pick<SkinIndex, 'hulls' | 'normals' | 'decals'>>(SKINS_INDEX_URL),
    fetchJson<string[]>(hullIndexUrl),
  ]);
  const sets = [
    ...Object.values(skins.hulls)
      .flat()
      .filter((name) => name !== null),
    ...Object.values(skins.normals ?? {}),
  ];
  return [
    ...new Set([
      SKINS_INDEX_URL,
      hullIndexUrl,
      hologramDatUrl,
      ...hullFiles.map((file) => `${base}hologram/${file}`),
      ...sets.map((name) => `${HOLOGRAM_SKINS_URL}sets/${name}.webp`),
      ...Object.values(skins.decals ?? {}).map(
        ({ file }) => `${HOLOGRAM_SKINS_URL}decals/${file}.webp`
      ),
    ]),
  ];
}

let urls: Promise<string[] | null> | null = null;

export function resetShipModelUrls(): void {
  urls = null;
}

registerTestReset(resetShipModelUrls);

export function fetchShipModelUrls(): Promise<string[] | null> {
  urls ??= readShipModelUrls().catch(() => {
    urls = null;
    return null;
  });
  return urls;
}

export async function cachedShipModelUrls(files: readonly string[]): Promise<Set<string>> {
  if (typeof caches === 'undefined') return new Set();
  try {
    const held = await Promise.all(
      [HOLOGRAM_CACHE, HOLOGRAM_INDEX_CACHE].map(async (name) => (await caches.open(name)).keys())
    );
    const keys = new Set(held.flat().map((request) => request.url));
    return new Set(files.filter((file) => keys.has(new URL(file, location.href).href)));
  } catch {
    return new Set();
  }
}
