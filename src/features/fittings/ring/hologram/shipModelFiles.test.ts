import { afterEach, describe, expect, it, vi } from 'vitest';
import { HOLOGRAM_SKINS_URL } from './skinsUrl';
import {
  cachedShipModelUrls,
  fetchShipModelUrls,
  resetShipModelUrls,
  shipModelBytes,
} from './shipModelFiles';

const INDEX = {
  hulls: { rifter: ['rifter_a', null, 'rifter_b'], slasher: ['rifter_a'] },
  normals: { rifter_a: 'rifter_a.n' },
  surfaces: { rifter_a: 'rifter_a.s' },
  decals: { rifter__minmatar: { file: 'mark' } },
};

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
  it('lists the index, every hull file and every skin file once', async () => {
    stubFetch({ 'skins.json': INDEX, 'hologram-files.json': ['a.hull', 'b.webp'] });

    const urls = await fetchShipModelUrls();

    expect(urls?.filter((url) => url.startsWith(HOLOGRAM_SKINS_URL))).toEqual([
      `${HOLOGRAM_SKINS_URL}skins.json`,
      `${HOLOGRAM_SKINS_URL}sets/rifter_a.webp`,
      `${HOLOGRAM_SKINS_URL}sets/rifter_b.webp`,
      `${HOLOGRAM_SKINS_URL}sets/rifter_a.n.webp`,
      `${HOLOGRAM_SKINS_URL}sets/rifter_a.s.webp`,
      `${HOLOGRAM_SKINS_URL}decals/mark.webp`,
    ]);
    expect(urls).toEqual(expect.arrayContaining(['/hologram/a.hull', '/hologram/b.webp']));
    expect(urls?.filter((url) => url.endsWith('.dat'))).toHaveLength(1);
  });

  it('is null when a list cannot be read, and asks again next time', async () => {
    stubFetch({ 'skins.json': INDEX });
    await expect(fetchShipModelUrls()).resolves.toBeNull();

    stubFetch({ 'skins.json': INDEX, 'hologram-files.json': [] });
    await expect(fetchShipModelUrls()).resolves.not.toBeNull();
  });
});

describe('shipModelBytes', () => {
  it('weighs a skin file well above a hull file, so a part-done download is not underestimated', () => {
    const skin = shipModelBytes([`${HOLOGRAM_SKINS_URL}sets/a.webp`]);
    expect(skin).toBeGreaterThan(5 * shipModelBytes(['/hologram/a.hull']));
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
