import { afterEach, describe, expect, it, vi } from 'vitest';
import { HOLOGRAM_SKINS_URL } from './skinsUrl';
import {
  cachedShipModelUrls,
  fetchShipModelUrls,
  resetShipModelUrls,
  shipModelBytes,
} from './shipModelFiles';

function stubFetch(responses: Record<string, unknown>) {
  const fetch = vi.fn(async (url: string) => {
    const key = Object.keys(responses).find((end) => url.endsWith(end));
    return key ? new Response(JSON.stringify(responses[key])) : new Response('no', { status: 404 });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetShipModelUrls();
});

describe('fetchShipModelUrls', () => {
  it('lists every hull file once and no skin file', async () => {
    const fetch = stubFetch({ 'hologram-files.json': ['a.hull', 'b.webp', 'a.hull'] });

    const urls = await fetchShipModelUrls();

    expect(urls?.filter((url) => url.startsWith('/hologram/'))).toEqual([
      '/hologram/a.hull',
      '/hologram/b.webp',
    ]);
    expect(urls?.filter((url) => url.endsWith('.dat'))).toHaveLength(1);
    expect(urls?.some((url) => url.startsWith(HOLOGRAM_SKINS_URL))).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('is null when the list cannot be read, and asks again next time', async () => {
    stubFetch({});
    await expect(fetchShipModelUrls()).resolves.toBeNull();

    stubFetch({ 'hologram-files.json': [] });
    await expect(fetchShipModelUrls()).resolves.not.toBeNull();
  });
});

describe('shipModelBytes', () => {
  it('grows with the number of files', () => {
    expect(shipModelBytes(['/hologram/a.hull', '/hologram/b.hull'])).toBe(
      2 * shipModelBytes(['/hologram/a.hull'])
    );
  });
});

describe('cachedShipModelUrls', () => {
  it('matches relative and absolute files against the absolute cache keys', async () => {
    const skin = `${HOLOGRAM_SKINS_URL}sets/a.webp`;
    vi.stubGlobal('location', new URL('https://neocomdesk.app/settings'));
    vi.stubGlobal('caches', {
      open: async () => ({
        keys: async () => [{ url: 'https://neocomdesk.app/hologram/a.hull' }, { url: skin }],
      }),
    });

    const cached = await cachedShipModelUrls(['/hologram/a.hull', '/hologram/b.hull', skin]);

    expect(cached).toEqual(new Set(['/hologram/a.hull', skin]));
  });
});
