import { LAZY_SDE_FILES } from '@/sde/lazySdeFiles';
import {
  LAZY_ASSET_TOTAL,
  cachedLazySdeFiles,
  hasControllingServiceWorker,
  warmLazySde,
  warmUrl,
  type WarmSignal,
} from '@/sde/warmLazySde';
import { runPool } from '@/lib/asyncPool';
import {
  cachedShipModelUrls,
  fetchShipModelUrls,
  shipModelBytes,
} from '@/features/fittings/ring/hologram/shipModelFiles';
import {
  cachedItemIconUrls,
  downloadItemIcon,
  fetchItemIconUrls,
  itemIconBytes,
} from './itemIcons';
import { cachedLazyChunks, fetchLazyChunkList } from '@/sde/lazyChunkList';
import { dogmaEngineAssetsCached } from '@/features/fittings/dogmaEngineAssets';
import { packSummary, summarizePacks, type OfflinePackId, type PackSummary } from './offlinePacks';

const EXTRA_CONCURRENCY = 6;

interface ExtraPack {
  id: OfflinePackId;
  bytes: (urls: readonly string[]) => number;
  list: () => Promise<string[] | null>;
  cached: (urls: readonly string[]) => Promise<Set<string>>;
  download: (url: string) => Promise<unknown>;
}

const EXTRA_PACKS: readonly ExtraPack[] = [
  {
    id: 'itemIcons',
    bytes: itemIconBytes,
    list: fetchItemIconUrls,
    cached: cachedItemIconUrls,
    download: downloadItemIcon,
  },
  {
    id: 'shipModels',
    bytes: shipModelBytes,
    list: fetchShipModelUrls,
    cached: cachedShipModelUrls,
    download: warmUrl,
  },
];

export interface OfflineStatus {
  packs: PackSummary[];
  engine: boolean;
  unlisted: OfflinePackId[];
  total: number;
  totalCached: number;
}

export async function readOfflineStatus(): Promise<OfflineStatus> {
  const [cachedFiles, engine, chunks, extras] = await Promise.all([
    cachedLazySdeFiles(),
    dogmaEngineAssetsCached(),
    fetchLazyChunkList(),
    Promise.all(
      EXTRA_PACKS.map(async (pack) => {
        const urls = await pack.list();
        return { id: pack.id, urls, held: urls ? (await pack.cached(urls)).size : 0 };
      })
    ),
  ]);
  const cachedChunks = await cachedLazyChunks(chunks);
  return {
    packs: [
      ...summarizePacks([...LAZY_SDE_FILES, ...chunks], new Set([...cachedFiles, ...cachedChunks])),
      ...extras.flatMap(({ id, urls, held }) => (urls ? [packSummary(id, urls.length, held)] : [])),
    ],
    engine,
    unlisted: extras.flatMap(({ id, urls }) => (urls ? [] : [id])),
    total: extras.reduce(
      (sum, { urls }) => sum + (urls?.length ?? 1),
      LAZY_ASSET_TOTAL + chunks.length
    ),
    totalCached: extras.reduce(
      (sum, { held }) => sum + held,
      cachedFiles.size + cachedChunks.size + (engine ? 1 : 0)
    ),
  };
}

export interface StorageEstimate {
  usage: number;
  quota: number;
}

export async function readStorageEstimate(): Promise<StorageEstimate | null> {
  try {
    const manager = typeof navigator === 'undefined' ? undefined : navigator.storage;
    if (!manager || typeof manager.estimate !== 'function') return null;
    const { usage, quota } = await manager.estimate();
    return typeof usage === 'number' && typeof quota === 'number' && quota > 0
      ? { usage, quota }
      : null;
  } catch {
    return null;
  }
}

export type DownloadOutcome = 'done' | 'no-service-worker' | 'cancelled' | 'no-space';

type ProgressListener = (done: number, total: number) => void;

interface ActiveDownload {
  promise: Promise<DownloadOutcome>;
  signal: WarmSignal;
  listeners: Set<ProgressListener>;
  last: [number, number] | null;
}

let active: ActiveDownload | null = null;

export function isDownloading(): boolean {
  return active !== null && !active.signal.cancelled;
}

export function cancelDownload(): void {
  if (active) active.signal.cancelled = true;
}

async function hasRoomFor(pack: ExtraPack, urls: readonly string[]): Promise<boolean> {
  const estimate = await readStorageEstimate();
  if (!estimate || urls.length === 0) return true;
  const held = await pack.cached(urls);
  const missing = urls.filter((url) => !held.has(url));
  return missing.length === 0 || estimate.quota - estimate.usage >= pack.bytes(missing);
}

async function downloadAll(
  signal: WarmSignal,
  report: ProgressListener
): Promise<'done' | 'no-space'> {
  const live = hasControllingServiceWorker() && navigator.onLine;
  const extras = await Promise.all(
    EXTRA_PACKS.map(async (pack) => ({ pack, urls: (live && (await pack.list())) || [] }))
  );
  const extraTotal = extras.reduce((sum, { urls }) => sum + urls.length, 0);
  let done = 0;
  let total = 0;
  await warmLazySde(signal, {
    force: true,
    onProgress: (lazyDone, lazyTotal) => {
      done = lazyDone;
      total = lazyTotal + extraTotal;
      report(done, total);
    },
  });
  let outcome: 'done' | 'no-space' = 'done';
  for (const { pack, urls } of extras) {
    if (!(await hasRoomFor(pack, urls))) {
      outcome = 'no-space';
      continue;
    }
    await runPool(
      urls,
      EXTRA_CONCURRENCY,
      async (url) => {
        try {
          await pack.download(url);
        } catch {}
        report(++done, total);
      },
      () => signal.cancelled || !navigator.onLine
    );
  }
  return outcome;
}

function startDownload(): ActiveDownload {
  const signal: WarmSignal = { cancelled: false };
  const listeners = new Set<ProgressListener>();
  const run: ActiveDownload = { signal, listeners, last: null, promise: undefined as never };
  run.promise = (async (): Promise<DownloadOutcome> => {
    let outcome: 'done' | 'no-space' = 'done';
    try {
      outcome = await downloadAll(signal, (done, total) => {
        run.last = [done, total];
        for (const listener of [...listeners]) listener(done, total);
      });
    } catch {}
    if (signal.cancelled) return 'cancelled';
    return hasControllingServiceWorker() ? outcome : 'no-service-worker';
  })().finally(() => {
    if (active === run) active = null;
  });
  return run;
}

export async function downloadEverything(onProgress: ProgressListener): Promise<DownloadOutcome> {
  while (active?.signal.cancelled) await active.promise;
  active ??= startDownload();
  const run = active;
  run.listeners.add(onProgress);
  if (run.last) onProgress(...run.last);
  try {
    return await run.promise;
  } finally {
    run.listeners.delete(onProgress);
  }
}
