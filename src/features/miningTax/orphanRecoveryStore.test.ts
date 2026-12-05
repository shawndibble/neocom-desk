import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { pullCursorKey } from '@/sync/localBookkeeping';
import { PAYEES } from '@/sync/syncedCollections';
import { declineReconnects, loadDeclinedReconnects, payeesPulled } from './orphanRecoveryStore';

const syncStatus = vi.hoisted(() => ({ configured: true }));
vi.mock('@/app/syncStatus', () => ({ isSyncConfigured: () => syncStatus.configured }));

beforeEach(async () => {
  syncStatus.configured = true;
  await db.settings.clear();
});

describe('declined reconnects', () => {
  it('remembers every dead Payee the pilot undid a reconnect for', async () => {
    await declineReconnects(['b']);
    await declineReconnects(['a', 'b']);
    expect([...(await loadDeclinedReconnects())]).toEqual(['a', 'b']);
  });
});

describe('payeesPulled', () => {
  it('waits for every character’s Payees to have been pulled once', async () => {
    await db.settings.put({ key: pullCursorKey(1, PAYEES.remoteName), value: 1 });
    expect(await payeesPulled([1])).toBe(true);
    expect(await payeesPulled([1, 2])).toBe(false);
  });

  it('is ready at once without sync', async () => {
    syncStatus.configured = false;
    expect(await payeesPulled([1, 2])).toBe(true);
  });
});
