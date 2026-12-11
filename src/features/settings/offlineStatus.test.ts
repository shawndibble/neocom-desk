import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchLazyChunkList: vi.fn<() => Promise<string[]>>(async () => []),
  cachedLazyChunks: vi.fn<(files: readonly string[]) => Promise<Set<string>>>(
    async () => new Set<string>()
  ),
  cachedLazySdeFiles: vi.fn<() => Promise<Set<string>>>(),
  warmLazySde: vi.fn(),
  hasControllingServiceWorker: vi.fn(() => true),
  dogmaEngineAssetsCached: vi.fn<() => Promise<boolean>>(),
  warmUrl: vi.fn<(url: string) => Promise<boolean>>(async () => true),
  fetchShipModelUrls: vi.fn<() => Promise<string[] | null>>(async () => []),
  cachedShipModelUrls: vi.fn<(files: readonly string[]) => Promise<Set<string>>>(
    async () => new Set<string>()
  ),
  fetchItemIconUrls: vi.fn<() => Promise<string[] | null>>(async () => []),
  cachedItemIconUrls: vi.fn<(files: readonly string[]) => Promise<Set<string>>>(
    async () => new Set<string>()
  ),
  downloadItemIcon: vi.fn<(url: string) => Promise<void>>(async () => {}),
}));
vi.mock('./itemIcons', () => ({
  fetchItemIconUrls: mocks.fetchItemIconUrls,
  cachedItemIconUrls: mocks.cachedItemIconUrls,
  downloadItemIcon: mocks.downloadItemIcon,
  itemIconBytes: (urls: readonly string[]) => urls.length * 5,
}));
vi.mock('@/features/fittings/ring/hologram/shipModelFiles', () => ({
  fetchShipModelUrls: mocks.fetchShipModelUrls,
  shipModelBytes: (urls: readonly string[]) => urls.length * 1000,
  cachedShipModelUrls: mocks.cachedShipModelUrls,
}));
vi.mock('@/sde/warmLazySde', () => ({
  LAZY_ASSET_TOTAL: 74,
  cachedLazySdeFiles: mocks.cachedLazySdeFiles,
  warmLazySde: mocks.warmLazySde,
  warmUrl: mocks.warmUrl,
  hasControllingServiceWorker: mocks.hasControllingServiceWorker,
}));
vi.mock('@/sde/lazyChunkList', () => ({
  fetchLazyChunkList: mocks.fetchLazyChunkList,
  cachedLazyChunks: mocks.cachedLazyChunks,
}));
vi.mock('@/features/fittings/dogmaEngineAssets', () => ({
  dogmaEngineAssetsCached: mocks.dogmaEngineAssetsCached,
}));

import {
  cancelDownload,
  downloadEverything,
  isDownloading,
  readOfflineStatus,
  readStorageEstimate,
} from './offlineStatus';

afterEach(() => {
  vi.clearAllMocks();
  mocks.hasControllingServiceWorker.mockReturnValue(true);
  vi.unstubAllGlobals();
});

describe('readOfflineStatus', () => {
  it('groups the cached files into packs and reports the engine', async () => {
    mocks.cachedLazySdeFiles.mockResolvedValue(new Set(['typeInfo/0.json', 'typeInfo/1.json']));
    mocks.dogmaEngineAssetsCached.mockResolvedValue(true);
    const status = await readOfflineStatus();
    expect(status.engine).toBe(true);
    expect(status.packs.find((pack) => pack.id === 'itemInfo')).toMatchObject({
      cached: 2,
      state: 'partial',
    });
    expect(status.totalCached).toBe(3);
    expect(status.total).toBe(74);
  });
});

describe('readOfflineStatus with build chunks', () => {
  const CHUNKS = ['assets/A-1.js', 'assets/B-2.js', 'assets/C-3.js'];

  it('lists the app pages as a pack and adds them to the totals', async () => {
    mocks.cachedLazySdeFiles.mockResolvedValue(new Set());
    mocks.dogmaEngineAssetsCached.mockResolvedValue(false);
    mocks.fetchLazyChunkList.mockResolvedValue(CHUNKS);
    mocks.cachedLazyChunks.mockResolvedValue(new Set([CHUNKS[0]]));
    const status = await readOfflineStatus();
    expect(status.packs.find((pack) => pack.id === 'appPages')).toMatchObject({
      total: 3,
      cached: 1,
      state: 'partial',
    });
    expect(status.total).toBe(74 + 3);
    expect(status.totalCached).toBe(1);
  });

  it('shows no app pages pack when the list cannot be read', async () => {
    mocks.cachedLazySdeFiles.mockResolvedValue(new Set());
    mocks.dogmaEngineAssetsCached.mockResolvedValue(false);
    mocks.fetchLazyChunkList.mockResolvedValue([]);
    const status = await readOfflineStatus();
    expect(status.packs.some((pack) => pack.id === 'appPages')).toBe(false);
    expect(status.total).toBe(74);
  });
});

describe('ship models', () => {
  const SHIPS = ['/hologram/a.hull', '/hologram/b.hull'];

  it('lists them as a pack and adds them to the totals', async () => {
    mocks.cachedLazySdeFiles.mockResolvedValue(new Set());
    mocks.dogmaEngineAssetsCached.mockResolvedValue(false);
    mocks.fetchShipModelUrls.mockResolvedValueOnce(SHIPS);
    mocks.cachedShipModelUrls.mockResolvedValueOnce(new Set([SHIPS[0]]));
    const status = await readOfflineStatus();
    expect(status.packs.find((pack) => pack.id === 'shipModels')).toMatchObject({
      total: 2,
      cached: 1,
    });
    expect(status.unlisted).toEqual([]);
    expect(status.total).toBe(74 + 2);
  });

  it('counts them as missing when their list cannot be read', async () => {
    mocks.cachedLazySdeFiles.mockResolvedValue(new Set());
    mocks.dogmaEngineAssetsCached.mockResolvedValue(false);
    mocks.fetchShipModelUrls.mockResolvedValueOnce(null);
    const status = await readOfflineStatus();
    expect(status.unlisted).toEqual(['shipModels']);
    expect(status.total).toBe(74 + 1);
  });

  it('downloads them after the rest, with one total from the start', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    mocks.fetchShipModelUrls.mockResolvedValueOnce(SHIPS);
    mocks.warmLazySde.mockImplementationOnce(async (_signal, options) => {
      expect(mocks.warmUrl).not.toHaveBeenCalled();
      options.onProgress(3, 3);
      return [];
    });
    const progress: [number, number][] = [];
    await downloadEverything((done, total) => progress.push([done, total]));
    expect(mocks.warmUrl.mock.calls.map(([url]) => url)).toEqual(SHIPS);
    expect(progress).toEqual([
      [3, 5],
      [4, 5],
      [5, 5],
    ]);
  });
});

describe('ship models without room', () => {
  it('skips them and says so', async () => {
    vi.stubGlobal('navigator', {
      onLine: true,
      storage: { estimate: async () => ({ usage: 90, quota: 100 }) },
    });
    mocks.fetchShipModelUrls.mockResolvedValueOnce(['/hologram/a.hull']);
    mocks.warmLazySde.mockResolvedValueOnce([]);
    await expect(downloadEverything(() => {})).resolves.toBe('no-space');
    expect(mocks.warmUrl).not.toHaveBeenCalled();
  });
});

describe('item icons', () => {
  const ICONS = ['/types/587/icon', '/types/2048/icon'];

  it('lists them as a pack, and downloads them before the ship models', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    mocks.cachedLazySdeFiles.mockResolvedValue(new Set());
    mocks.dogmaEngineAssetsCached.mockResolvedValue(false);
    mocks.fetchItemIconUrls.mockResolvedValueOnce(ICONS).mockResolvedValueOnce(ICONS);
    mocks.fetchShipModelUrls
      .mockResolvedValueOnce(['/hologram/a.hull'])
      .mockResolvedValueOnce(['/hologram/a.hull']);
    mocks.warmLazySde.mockResolvedValueOnce([]);
    const status = await readOfflineStatus();
    expect(status.packs.find((pack) => pack.id === 'itemIcons')).toMatchObject({ total: 2 });
    await downloadEverything(() => {});
    expect(mocks.downloadItemIcon.mock.calls.map(([url]) => url)).toEqual(ICONS);
    expect(mocks.downloadItemIcon.mock.invocationCallOrder[1]).toBeLessThan(
      mocks.warmUrl.mock.invocationCallOrder[0]
    );
  });

  it('still downloads them when only the ship models do not fit', async () => {
    vi.stubGlobal('navigator', {
      onLine: true,
      storage: { estimate: async () => ({ usage: 50, quota: 100 }) },
    });
    mocks.fetchItemIconUrls.mockResolvedValueOnce(ICONS);
    mocks.fetchShipModelUrls.mockResolvedValueOnce(['/hologram/a.hull']);
    mocks.warmLazySde.mockResolvedValueOnce([]);
    await expect(downloadEverything(() => {})).resolves.toBe('no-space');
    expect(mocks.downloadItemIcon).toHaveBeenCalledTimes(2);
    expect(mocks.warmUrl).not.toHaveBeenCalled();
  });
});

describe('readStorageEstimate', () => {
  it('returns usage and quota', async () => {
    vi.stubGlobal('navigator', {
      storage: { estimate: async () => ({ usage: 10, quota: 100 }) },
    });
    await expect(readStorageEstimate()).resolves.toEqual({ usage: 10, quota: 100 });
  });

  it('is null where unsupported, incomplete or throwing', async () => {
    vi.stubGlobal('navigator', {});
    await expect(readStorageEstimate()).resolves.toBeNull();
    vi.stubGlobal('navigator', { storage: { estimate: async () => ({ usage: 10 }) } });
    await expect(readStorageEstimate()).resolves.toBeNull();
    vi.stubGlobal('navigator', {
      storage: {
        estimate: async () => {
          throw new Error('x');
        },
      },
    });
    await expect(readStorageEstimate()).resolves.toBeNull();
  });
});

describe('downloadEverything', () => {
  it('runs the forced warm, passes progress through and says it finished', async () => {
    mocks.warmLazySde.mockImplementation(async (_signal, options) => {
      options.onProgress(3, 74);
      return [];
    });
    const onProgress = vi.fn();
    await expect(downloadEverything(onProgress)).resolves.toBe('done');
    expect(mocks.warmLazySde).toHaveBeenCalledWith(
      { cancelled: false },
      expect.objectContaining({ force: true })
    );
    expect(onProgress).toHaveBeenCalledWith(3, 74);
    expect(isDownloading()).toBe(false);
  });

  it('names the missing service worker instead of pretending the files failed', async () => {
    mocks.hasControllingServiceWorker.mockReturnValue(false);
    mocks.warmLazySde.mockResolvedValue([]);
    await expect(downloadEverything(() => {})).resolves.toBe('no-service-worker');
  });

  it('joins a run under way rather than starting a second one', async () => {
    let finish: () => void = () => {};
    mocks.warmLazySde.mockImplementation(async (_signal, options) => {
      options.onProgress(5, 74);
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      return [];
    });
    const first = vi.fn();
    const second = vi.fn();
    const a = downloadEverything(first);
    const b = downloadEverything(second);
    expect(isDownloading()).toBe(true);
    await vi.waitFor(() => expect(first).toHaveBeenCalledWith(5, 74));
    expect(second).toHaveBeenCalledWith(5, 74);
    finish();
    await expect(Promise.all([a, b])).resolves.toEqual(['done', 'done']);
    expect(mocks.warmLazySde).toHaveBeenCalledOnce();
  });

  it('cancels, reports it, and starts a fresh pass for the next call', async () => {
    let signalSeen: { cancelled: boolean } | null = null;
    let finish: () => void = () => {};
    mocks.warmLazySde.mockImplementationOnce(async (signal) => {
      signalSeen = signal;
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      return [];
    });
    const first = downloadEverything(() => {});
    await vi.waitFor(() => expect(signalSeen).not.toBeNull());
    cancelDownload();
    expect(isDownloading()).toBe(false);
    expect((signalSeen as { cancelled: boolean } | null)?.cancelled).toBe(true);

    mocks.warmLazySde.mockResolvedValueOnce([]);
    const next = downloadEverything(() => {});
    finish();
    await expect(first).resolves.toBe('cancelled');
    await expect(next).resolves.toBe('done');
    expect(mocks.warmLazySde).toHaveBeenCalledTimes(2);
  });
});
