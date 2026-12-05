import { isSyncConfigured } from '@/app/syncStatus';
import { db } from '@/db';
import { pullCursorKey } from '@/sync/localBookkeeping';

export async function collectionsPulled(
  characterIds: readonly number[],
  remoteNames: readonly string[]
): Promise<boolean> {
  if (!isSyncConfigured()) return true;
  const cursors = await db.settings.bulkGet(
    characterIds.flatMap((id) => remoteNames.map((name) => pullCursorKey(id, name)))
  );
  return cursors.every((c) => c !== undefined);
}
