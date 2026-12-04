import { Readable, pipeline } from 'node:stream';
import { extract as tarExtract } from 'tar-stream';
import { isPlainRecord } from './guards.js';
import { addDays } from './marketOpenPrices.js';

export const DESTROYED_R2_PREFIX = 'destroyed-per-day/';
export const DESTROYED_SHARD_COUNT = 1024;
export const DESTROYED_WINDOW_DAYS = 400;
export const MIN_PLAUSIBLE_KILLMAILS = 3000;

export type DestroyedTally = Map<number, number>;
export type DestroyedShardTypes = Record<string, Record<string, number>>;

export function killmailArchiveUrl(date: string): string {
  return `https://data.everef.net/killmails/${date.slice(0, 4)}/killmails-${date}.tar.bz2`;
}

export function destroyedShardKey(typeId: number): string {
  return `${DESTROYED_R2_PREFIX}shards/${typeId % DESTROYED_SHARD_COUNT}.json`;
}

function bump(tally: DestroyedTally, typeId: unknown, quantity: unknown): void {
  if (!Number.isInteger(typeId) || typeof quantity !== 'number' || !(quantity > 0)) return;
  tally.set(typeId as number, (tally.get(typeId as number) ?? 0) + quantity);
}

function countItems(items: unknown, tally: DestroyedTally): void {
  if (!Array.isArray(items)) return;
  for (const item of items) {
    if (!isPlainRecord(item)) continue;
    bump(tally, item.item_type_id, item.quantity_destroyed);
    countItems(item.items, tally);
  }
}

export function countKillmail(killmail: unknown, tally: DestroyedTally): boolean {
  if (!isPlainRecord(killmail) || !isPlainRecord(killmail.victim)) return false;
  bump(tally, killmail.victim.ship_type_id, 1);
  countItems(killmail.victim.items, tally);
  return true;
}

export async function foldKillmailTar(
  tar: Readable
): Promise<{ tally: DestroyedTally; killmails: number }> {
  const tally: DestroyedTally = new Map();
  let killmails = 0;
  let skipped = 0;
  const extract = tarExtract();
  pipeline(tar, extract as unknown as NodeJS.WritableStream, () => {});
  try {
    for await (const entry of extract) {
      if (!entry.header.name.endsWith('.json')) {
        entry.resume();
        continue;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of entry) chunks.push(chunk as Buffer);
      try {
        if (countKillmail(JSON.parse(Buffer.concat(chunks).toString('utf8')), tally)) {
          killmails += 1;
        }
      } catch {
        skipped += 1;
      }
    }
  } finally {
    tar.destroy();
  }
  if (skipped > 0) console.warn('Destroyed per day skipped unreadable entries', { skipped });
  return { tally, killmails };
}

export function mergeDestroyedDay(
  existing: Record<string, number> | undefined,
  date: string,
  count: number
): Record<string, number> {
  const cutoff = addDays(date, -(DESTROYED_WINDOW_DAYS - 1));
  const kept = Object.entries(existing ?? {}).filter(([d]) => d >= cutoff && d !== date);
  const days: [string, number][] = [...kept, [date, count]];
  return Object.fromEntries(days.sort(([a], [b]) => a.localeCompare(b)));
}

export function groupByShard(tally: DestroyedTally): Map<string, [number, number][]> {
  const byShard = new Map<string, [number, number][]>();
  for (const entry of tally) {
    const key = destroyedShardKey(entry[0]);
    const list = byShard.get(key);
    if (list) list.push(entry);
    else byShard.set(key, [entry]);
  }
  return byShard;
}
