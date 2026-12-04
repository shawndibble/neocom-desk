import { R2_SNAPSHOT_ORIGIN } from '@/features/contractSearch/r2OfferSnapshot';
import { isPlainRecord } from '@/engine/guards';
import { DAY_MS } from '@/lib/age';

export const DESTROYED_SHARD_COUNT = 1024;
const READ_TIMEOUT_MS = 20_000;

export function destroyedShardUrl(typeId: number): string {
  return `${R2_SNAPSHOT_ORIGIN}/destroyed-per-day/shards/${typeId % DESTROYED_SHARD_COUNT}.json`;
}

export const DESTROYED_STATE_URL = `${R2_SNAPSHOT_ORIGIN}/destroyed-per-day/last-run.json`;

export interface DestroyedSeries {
  asOf: string;
  from: string;
  counts: ReadonlyMap<string, number>;
}

async function fetchObject(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(READ_TIMEOUT_MS) });
  if (!response.ok) return null;
  return response.json();
}

export function parseDestroyed(
  shard: unknown,
  state: unknown,
  typeId: number
): DestroyedSeries | null {
  if (!isPlainRecord(state) || typeof state.date !== 'string') return null;
  if (!isPlainRecord(shard) || !isPlainRecord(shard.types)) return null;
  const days = shard.types[String(typeId)];
  if (!isPlainRecord(days)) return null;
  const counts = new Map<string, number>();
  for (const [date, count] of Object.entries(days)) {
    if (typeof count === 'number' && count > 0) counts.set(date, count);
  }
  if (counts.size === 0) return null;
  return { asOf: state.date, from: [...counts.keys()].sort()[0]!, counts };
}

export async function loadDestroyedPerDay(typeId: number): Promise<DestroyedSeries | null> {
  try {
    const [shard, state] = await Promise.all([
      fetchObject(destroyedShardUrl(typeId)),
      fetchObject(DESTROYED_STATE_URL),
    ]);
    return parseDestroyed(shard, state, typeId);
  } catch {
    return null;
  }
}

export function destroyedAsOfDate(series: DestroyedSeries): Date {
  return new Date(Date.parse(`${series.asOf}T00:00:00Z`) + DAY_MS);
}
