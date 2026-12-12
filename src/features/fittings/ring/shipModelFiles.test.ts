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
  it('lists the index, the backdrop and every hull file once, and no skin file', async () => {
    const fetch = stubFetch({
      'ships.json': {
        types: { 1: 'a', 2: 'b' },
        hulls: {
          a: { mesh: 'a.1', normalMaps: ['n.1'] },
          b: { mesh: 'b.1', normalMaps: ['n.1'] },
        },
      },
    });

    const urls = await fetchShipModelUrls();

    expect(urls).toEqual([
      `${HOLOGRAM_SKINS_URL}ships.json`,
      ...Array.from({ length: 6 }, (_, i) => `/hologram/nebula-${i}.webp`),
      '/hologram/grid.webp',
      `${HOLOGRAM_SKINS_URL}hulls/a.1.hull`,
      `${HOLOGRAM_SKINS_URL}normals/n.1.webp`,
      `${HOLOGRAM_SKINS_URL}hulls/b.1.hull`,
    ]);
    expect(urls?.some((url) => url.includes('/sets/'))).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('is null when the list cannot be read, and asks again next time', async () => {
    stubFetch({});
    await expect(fetchShipModelUrls()).resolves.toBeNull();

    stubFetch({ 'ships.json': { types: {}, hulls: {} } });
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
