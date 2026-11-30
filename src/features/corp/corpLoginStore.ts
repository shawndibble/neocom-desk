import { db } from '@/db';
import {
  loginKey,
  loginsToRecord,
  pruneBefore,
  summariseLogins,
  type CorpLoginHistory,
} from '@/engine/corp/loginHistory';
import type { MemberActivity } from '@/engine/corp/members';

export async function recordCorpLogins(
  corporationId: number,
  members: readonly MemberActivity[],
  nowMs: number
): Promise<CorpLoginHistory | null> {
  try {
    return await db.transaction('rw', db.corpLogins, async () => {
      await db.corpLogins.where('logonMs').below(pruneBefore(nowMs)).delete();
      const held = await db.corpLogins.where('corporationId').equals(corporationId).toArray();
      const fresh = loginsToRecord(corporationId, members, nowMs, new Set(held.map(loginKey)));
      if (fresh.length > 0) await db.corpLogins.bulkAdd(fresh);
      return summariseLogins(corporationId, [...held, ...fresh], nowMs);
    });
  } catch (error) {
    console.warn('Corp member logins could not be recorded', error);
    return null;
  }
}

export async function forgetCorpLoginsOutside(corporationIds: ReadonlySet<number>): Promise<void> {
  const held = await db.corpLogins.orderBy('corporationId').uniqueKeys();
  const gone = held.filter((id) => !corporationIds.has(Number(id)));
  if (gone.length > 0) await db.corpLogins.where('corporationId').anyOf(gone).delete();
}
