import hologramDatUrl from '@eveshipfit/hologram/dist/hologram.dat?url';
import { cachedUrls } from '@/lib/cachedUrls';
import { fetchJsonWithIdleTimeout } from '@/lib/idleTimeout';
import { registerTestReset } from '@/lib/testResets';
import type { SkinIndex } from './skin';
import { HOLOGRAM_CACHE, HOLOGRAM_INDEX_CACHE, HOLOGRAM_SKINS_URL } from './skinsUrl';

const SKIN_FILE_BYTES = 580_000;
const HULL_FILE_BYTES = 49_000;

const SKINS_INDEX_URL = `${HOLOGRAM_SKINS_URL}skins.json`;

export function shipModelBytes(urls: readonly string[]): number {
  return urls.reduce(
    (sum, url) => sum + (url.startsWith(HOLOGRAM_SKINS_URL) ? SKIN_FILE_BYTES : HULL_FILE_BYTES),
    0
  );
}

async function readShipModelUrls(): Promise<string[]> {
  const base = import.meta.env.BASE_URL;
  const hullIndexUrl = `${base}hologram-files.json`;
  const [skins, hullFiles] = await Promise.all([
    fetchJsonWithIdleTimeout<Pick<SkinIndex, 'hulls' | 'normals' | 'surfaces' | 'decals'>>(
      SKINS_INDEX_URL,
      'skins.json'
    ),
    fetchJsonWithIdleTimeout<string[]>(hullIndexUrl, 'hologram-files.json'),
  ]);
  const sets = [
    ...Object.values(skins.hulls)
      .flat()
      .filter((name) => name !== null),
    ...Object.values(skins.normals ?? {}),
    ...Object.values(skins.surfaces ?? {}),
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

export function cachedShipModelUrls(files: readonly string[]): Promise<Set<string>> {
  return cachedUrls([HOLOGRAM_CACHE, HOLOGRAM_INDEX_CACHE], files);
}
