import { Readable, pipeline } from 'node:stream';
import { gzipSync } from 'node:zlib';
import unbzip2Stream from 'unbzip2-stream';
import { runPool } from './asyncPool.js';
import { DESTROYED_R2_PREFIX } from './destroyedKeys.js';
import {
  MIN_PLAUSIBLE_KILLMAILS,
  foldKillmailTar,
  groupByShard,
  killmailArchiveUrl,
  mergeDestroyedDay,
  type DestroyedShardTypes,
  type DestroyedTally,
} from './destroyedPerDay.js';
import { ESI_USER_AGENT } from './esiClient.js';
import { isPlainRecord } from './guards.js';
import { previousUtcDate } from './marketOpenPrices.js';
import { r2ConfigFromEnv } from './publicDataActiveWars.js';
import { createR2Get, createR2Put, type R2Get, type R2Put } from './r2Client.js';

export const DESTROYED_STATE_R2_KEY = `${DESTROYED_R2_PREFIX}last-run.json`;
const STATE_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const SHARD_HEADERS = {
  'Content-Type': 'application/json',
  'Content-Encoding': 'gzip',
  'Cache-Control': 'public, max-age=3600',
};
const WRITE_CONCURRENCY = 32;

export interface PublicDestroyedPerDayDeps {
  get: R2Get;
  put: R2Put;
  now?: () => number;
  foldUrlImpl?: (url: string) => Promise<{ tally: DestroyedTally; killmails: number }>;
}

async function foldUrl(url: string): Promise<{ tally: DestroyedTally; killmails: number }> {
  const response = await fetch(url, { headers: { 'User-Agent': ESI_USER_AGENT } });
  if (!response.ok || !response.body) {
    throw new Error(`EVE Ref killmail archive fetch failed: HTTP ${response.status}`);
  }
  const tar = pipeline(
    Readable.fromWeb(response.body as import('node:stream/web').ReadableStream<Uint8Array>),
    unbzip2Stream(),
    () => {}
  );
  return foldKillmailTar(tar);
}

export async function publishDestroyedPerDay(deps: PublicDestroyedPerDayDeps): Promise<boolean> {
  const date = previousUtcDate(new Date((deps.now ?? Date.now)()));
  const state = await deps.get(DESTROYED_STATE_R2_KEY);
  if (isPlainRecord(state) && state.date === date) {
    console.info('Destroyed per day already published', { date });
    return false;
  }
  const { tally, killmails } = await (deps.foldUrlImpl ?? foldUrl)(killmailArchiveUrl(date));
  console.info('Destroyed per day fold', { date, killmails, types: tally.size });
  if (killmails < MIN_PLAUSIBLE_KILLMAILS) {
    throw new Error(`Destroyed per day: nothing published (${killmails} killmails for ${date})`);
  }
  let written = 0;
  await runPool([...groupByShard(tally)], WRITE_CONCURRENCY, async ([key, entries]) => {
    const shard = await deps.get(key);
    const types: DestroyedShardTypes =
      isPlainRecord(shard) && isPlainRecord(shard.types)
        ? (shard.types as DestroyedShardTypes)
        : {};
    const merged: DestroyedShardTypes = { ...types };
    for (const [typeId, count] of entries) {
      merged[typeId] = mergeDestroyedDay(types[typeId], date, count);
    }
    const body = JSON.stringify({ types: merged });
    if (body === JSON.stringify({ types })) return;
    await deps.put(key, gzipSync(body), SHARD_HEADERS);
    written += 1;
  });
  await deps.put(DESTROYED_STATE_R2_KEY, JSON.stringify({ date }), STATE_HEADERS);
  console.info('Destroyed per day published', { date, written });
  return true;
}

export async function runPublicDestroyedPerDay(
  env: Record<string, string | undefined>
): Promise<void> {
  const config = r2ConfigFromEnv(env);
  await publishDestroyedPerDay({ get: createR2Get(config), put: createR2Put(config) });
}
