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
  SHIP_MODEL_BYTES,
} from '@/features/fittings/ring/hologram/shipModelFiles';
import { cachedLazyChunks, fetchLazyChunkList } from '@/sde/lazyChunkList';
import { dogmaEngineAssetsCached } from '@/features/fittings/dogmaEngineAssets';
import { packSummary, summarizePacks, type PackSummary } from './offlinePacks';

const SHIP_MODEL_CONCURRENCY = 6;

export interface OfflineStatus {
  packs: PackSummary[];
  engine: boolean;
  shipModelsListed: boolean;
  total: number;
  totalCached: number;
}

export async function readOfflineStatus(): Promise<OfflineStatus> {
  const [cachedFiles, engine, chunks, ships] = await Promise.all([
    cachedLazySdeFiles(),
    dogmaEngineAssetsCached(),
    fetchLazyChunkList(),
    fetchShipModelUrls(),
  ]);
  const cachedChunks = await cachedLazyChunks(chunks);
  const cachedShips = ships ? await cachedShipModelUrls(ships) : new Set<string>();
  return {
    packs: [
      ...summarizePacks([...LAZY_SDE_FILES, ...chunks], new Set([...cachedFiles, ...cachedChunks])),
      ...(ships ? [packSummary('shipModels', ships.length, cachedShips.size)] : []),
    ],
    engine,
    shipModelsListed: ships !== null,
    total: LAZY_ASSET_TOTAL + chunks.length + (ships?.length ?? 1),
    totalCached: cachedFiles.size + cachedChunks.size + cachedShips.size + (engine ? 1 : 0),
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

async function hasRoomFor(ships: readonly string[]): Promise<boolean> {
  const estimate = await readStorageEstimate();
  if (!estimate || ships.length === 0) return true;
  const missing = ships.length - (await cachedShipModelUrls(ships)).size;
  return estimate.quota - estimate.usage >= (SHIP_MODEL_BYTES * missing) / ships.length;
}

async function downloadAll(
  signal: WarmSignal,
  report: ProgressListener
): Promise<'done' | 'no-space'> {
  const ships =
    (hasControllingServiceWorker() && navigator.onLine && (await fetchShipModelUrls())) || [];
  let done = 0;
  let total = 0;
  await warmLazySde(signal, {
    force: true,
    onProgress: (lazyDone, lazyTotal) => {
      done = lazyDone;
      total = lazyTotal + ships.length;
      report(done, total);
    },
  });
  if (!(await hasRoomFor(ships))) return 'no-space';
  await runPool(
    ships,
    SHIP_MODEL_CONCURRENCY,
    async (url) => {
      try {
        await warmUrl(url);
      } catch {}
      report(++done, total);
    },
    () => signal.cancelled || !navigator.onLine
  );
  return 'done';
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
