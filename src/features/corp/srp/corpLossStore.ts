import { db, type CorpLossRecord } from '@/db';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { fetchCorpLosses } from '@/lib/zkillboard';

export const LOSS_KEEP_MS = 120 * DAY_MS;
export const LOSS_REFETCH_MS = HOUR_MS;

interface SyncMark {
  at: number;
  partial: boolean;
}

const markKey = (corporationId: number) => `srpCorpLosses:${corporationId}`;

export async function syncCorpLosses(
  corporationId: number,
  now = Date.now()
): Promise<{ partial: boolean }> {
  const stored = (await db.settings.get(markKey(corporationId)))?.value as SyncMark | undefined;
  if (stored && now - stored.at < LOSS_REFETCH_MS) return { partial: stored.partial };
  const cutoff = now - LOSS_KEEP_MS;
  const known = new Set(
    await db.corpLosses
      .where('corporationId')
      .equals(corporationId)
      .filter((r) => r.time >= cutoff)
      .primaryKeys()
      .then((keys) => keys.map(([, killmailId]) => killmailId))
  );
  const read = await fetchCorpLosses(corporationId, cutoff, known);
  if (!read.ok) throw new Error(`zkillboard corp losses: ${read.reason}`);
  const mark: SyncMark = { at: now, partial: !read.reachesBack };
  await db.transaction('rw', db.corpLosses, db.settings, async () => {
    await db.corpLosses.bulkPut(
      read.losses.map((l) => ({
        corporationId,
        killmailId: l.killmailId,
        time: l.time,
        hullTypeId: l.shipTypeId,
        value: l.value,
      }))
    );
    await db.corpLosses
      .where('corporationId')
      .equals(corporationId)
      .filter((r) => r.time < cutoff)
      .delete();
    await db.settings.put({ key: markKey(corporationId), value: mark });
  });
  return { partial: mark.partial };
}

export function readCorpLosses(corporationId: number, sinceMs: number): Promise<CorpLossRecord[]> {
  return db.corpLosses
    .where('corporationId')
    .equals(corporationId)
    .filter((r) => r.time >= sinceMs)
    .toArray();
}
