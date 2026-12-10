import { loadGroupCategories, loadTypes } from '@/sde/loadSde';
import { typeIconUrl } from '@/lib/eveImages';
import { ITEM_ICON_CACHE, OFFLINE_PACK_FETCH_MODE } from '@/lib/swRoutes';
import { cachedUrls } from '@/lib/cachedUrls';
import {
  CHARGE_CATEGORY_ID,
  DRONE_CATEGORY_ID,
  FIGHTER_CATEGORY_ID,
  IMPLANT_CATEGORY_ID,
  MODULE_CATEGORY_ID,
  SHIP_CATEGORY_ID,
  SUBSYSTEM_CATEGORY_ID,
} from '@/sde/categories';

const ICON_FILE_BYTES = 5_700;

const ICON_TIMEOUT_MS = 30_000;
const FITTING_CATEGORIES = new Set([
  SHIP_CATEGORY_ID,
  MODULE_CATEGORY_ID,
  CHARGE_CATEGORY_ID,
  DRONE_CATEGORY_ID,
  IMPLANT_CATEGORY_ID,
  SUBSYSTEM_CATEGORY_ID,
  FIGHTER_CATEGORY_ID,
]);

export function itemIconBytes(urls: readonly string[]): number {
  return urls.length * ICON_FILE_BYTES;
}

export async function fetchItemIconUrls(): Promise<string[] | null> {
  try {
    const [types, categories] = await Promise.all([loadTypes(), loadGroupCategories()]);
    return Object.entries(types)
      .filter(([, type]) => FITTING_CATEGORIES.has(categories[String(type.groupID)]))
      .map(([typeId]) => typeIconUrl(Number(typeId), 64));
  } catch {
    return null;
  }
}

export function cachedItemIconUrls(urls: readonly string[]): Promise<Set<string>> {
  return cachedUrls([ITEM_ICON_CACHE], urls);
}

export async function downloadItemIcon(url: string): Promise<void> {
  const cache = await caches.open(ITEM_ICON_CACHE);
  if (await cache.match(url)) return;
  await cache.add(
    new Request(url, {
      cache: OFFLINE_PACK_FETCH_MODE,
      signal: AbortSignal.timeout(ICON_TIMEOUT_MS),
    })
  );
}
