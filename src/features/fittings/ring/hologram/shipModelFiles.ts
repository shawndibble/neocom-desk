import { cachedUrls } from '@/lib/cachedUrls';
import { fetchJsonWithIdleTimeout } from '@/lib/idleTimeout';
import { registerTestReset } from '@/lib/testResets';
import { SHIP_INDEX_URL, shipIndexUrls, type ShipIndex } from './ships';
import { HOLOGRAM_CACHE, HOLOGRAM_INDEX_CACHE } from './skinsUrl';

const HULL_FILE_BYTES = 49_000;

export function shipModelBytes(urls: readonly string[]): number {
  return urls.length * HULL_FILE_BYTES;
}

async function readShipModelUrls(): Promise<string[]> {
  return shipIndexUrls(await fetchJsonWithIdleTimeout<ShipIndex>(SHIP_INDEX_URL, 'ships.json'));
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
