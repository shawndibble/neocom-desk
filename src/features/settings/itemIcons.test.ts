import { afterEach, describe, expect, it, vi } from 'vitest';
import { cachedItemIconUrls, downloadItemIcon, fetchItemIconUrls } from './itemIcons';

const mocks = vi.hoisted(() => ({
  loadTypes: vi.fn(),
  loadGroupCategories: vi.fn(),
}));
vi.mock('@/sde/loadSde', () => mocks);

const ICON = (id: number) => `https://images.evetech.net/types/${id}/icon?size=64`;

function stubCache(held: string[]) {
  const cache = {
    keys: vi.fn(async () => held.map((url) => ({ url }))),
    match: vi.fn(async (url: string) => (held.includes(url) ? new Response() : undefined)),
    add: vi.fn(async (request: Request) => void held.push(request.url)),
  };
  vi.stubGlobal('caches', { open: async () => cache });
  return cache;
}

afterEach(() => vi.unstubAllGlobals());

describe('fetchItemIconUrls', () => {
  it('lists an icon for every ship and fittable item, and nothing else', async () => {
    mocks.loadTypes.mockResolvedValueOnce({
      '587': { groupID: 25 },
      '2048': { groupID: 60 },
      '34': { groupID: 18 },
    });
    mocks.loadGroupCategories.mockResolvedValueOnce({ '25': 6, '60': 7, '18': 4 });
    await expect(fetchItemIconUrls()).resolves.toEqual([ICON(587), ICON(2048)]);
  });

  it('is null when the item list cannot be read', async () => {
    mocks.loadTypes.mockRejectedValueOnce(new Error('offline'));
    await expect(fetchItemIconUrls()).resolves.toBeNull();
  });
});

describe('the icon store', () => {
  it('reports what it holds', async () => {
    stubCache([ICON(587)]);
    await expect(cachedItemIconUrls([ICON(587), ICON(2048)])).resolves.toEqual(
      new Set([ICON(587)])
    );
  });

  it('fetches only what is missing, past the browsing image cache', async () => {
    const cache = stubCache([ICON(587)]);
    await downloadItemIcon(ICON(587));
    await downloadItemIcon(ICON(2048));
    expect(cache.add).toHaveBeenCalledOnce();
    const [request] = cache.add.mock.calls[0];
    expect(request.url).toBe(ICON(2048));
    expect(request.cache).toBe('no-store');
  });
});
