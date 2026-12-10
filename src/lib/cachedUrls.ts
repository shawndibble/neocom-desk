export async function cachedUrls(
  cacheNames: readonly string[],
  urls: readonly string[]
): Promise<Set<string>> {
  if (typeof caches === 'undefined') return new Set();
  try {
    const held = await Promise.all(
      cacheNames.map(async (name) => (await caches.open(name)).keys())
    );
    const keys = new Set(held.flat().map((request) => request.url));
    return new Set(urls.filter((url) => keys.has(new URL(url, globalThis.location?.href).href)));
  } catch {
    return new Set();
  }
}
