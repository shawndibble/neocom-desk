import { db } from '@/db';

const DECLINED_KEY = 'miningTaxDeclinedPayeeReconnects';

export async function loadDeclinedReconnects(): Promise<Set<string>> {
  const value = (await db.settings.get(DECLINED_KEY))?.value;
  return new Set(
    Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
  );
}

export async function declineReconnects(payeeIds: readonly string[]): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const held = await loadDeclinedReconnects();
    for (const id of payeeIds) held.add(id);
    await db.settings.put({ key: DECLINED_KEY, value: [...held].sort() });
  });
}
