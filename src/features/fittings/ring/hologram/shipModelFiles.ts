import hologramDatUrl from '@eveshipfit/hologram/dist/hologram.dat?url';
import { cachedUrls } from '@/lib/cachedUrls';
import { fetchJsonWithIdleTimeout } from '@/lib/idleTimeout';
import { registerTestReset } from '@/lib/testResets';
import { HOLOGRAM_CACHE, HOLOGRAM_INDEX_CACHE } from './skinsUrl';

const HULL_FILE_BYTES = 49_000;

export function shipModelBytes(urls: readonly string[]): number {
  return urls.length * HULL_FILE_BYTES;
}

async function readShipModelUrls(): Promise<string[]> {
  const base = import.meta.env.BASE_URL;
  const hullIndexUrl = `${base}hologram-files.json`;
  const hullFiles = await fetchJsonWithIdleTimeout<string[]>(hullIndexUrl, 'hologram-files.json');
  return [
    ...new Set([
      hullIndexUrl,
      hologramDatUrl,
      ...hullFiles.map((file) => `${base}hologram/${file}`),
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
