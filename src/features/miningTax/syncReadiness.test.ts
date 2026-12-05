import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { pullCursorKey } from '@/sync/localBookkeeping';
import { collectionsPulled } from './syncReadiness';

const syncStatus = vi.hoisted(() => ({ configured: true }));
vi.mock('@/app/syncStatus', () => ({ isSyncConfigured: () => syncStatus.configured }));

beforeEach(async () => {
  syncStatus.configured = true;
  await db.settings.clear();
});

describe('collectionsPulled', () => {
  it('waits for every character to have pulled every collection once', async () => {
    await db.settings.bulkPut([
      { key: pullCursorKey(1, 'payees'), value: 1 },
      { key: pullCursorKey(1, 'links'), value: 1 },
      { key: pullCursorKey(2, 'payees'), value: 1 },
    ]);
    expect(await collectionsPulled([1], ['payees', 'links'])).toBe(true);
    expect(await collectionsPulled([1, 2], ['payees'])).toBe(true);
    expect(await collectionsPulled([1, 2], ['payees', 'links'])).toBe(false);
  });

  it('is ready at once without sync', async () => {
    syncStatus.configured = false;
    expect(await collectionsPulled([1, 2], ['payees'])).toBe(true);
  });
});
