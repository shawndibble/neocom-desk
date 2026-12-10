import { loadGroupCategories, loadTypes } from '@/sde/loadSde';
import { typeIconUrl } from '@/lib/eveImages';
import { ITEM_ICON_CACHE } from '@/lib/swRoutes';

export const ITEM_ICON_BYTES = 40_500_000;

const ICON_TIMEOUT_MS = 30_000;
const FITTING_CATEGORIES = new Set([6, 7, 8, 18, 20, 32, 87]);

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

export async function cachedItemIconUrls(urls: readonly string[]): Promise<Set<string>> {
  if (typeof caches === 'undefined') return new Set();
  try {
    const keys = await (await caches.open(ITEM_ICON_CACHE)).keys();
    const held = new Set(keys.map((request) => request.url));
    return new Set(urls.filter((url) => held.has(url)));
  } catch {
    return new Set();
  }
}

export async function downloadItemIcon(url: string): Promise<void> {
  const cache = await caches.open(ITEM_ICON_CACHE);
  if (await cache.match(url)) return;
  await cache.add(
    new Request(url, { cache: 'no-store', signal: AbortSignal.timeout(ICON_TIMEOUT_MS) })
  );
}
