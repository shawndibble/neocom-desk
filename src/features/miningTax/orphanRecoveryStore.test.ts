import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db';
import { declineReconnects, loadDeclinedReconnects } from './orphanRecoveryStore';

beforeEach(async () => {
  await db.settings.clear();
});

describe('declined reconnects', () => {
  it('remembers every dead Payee the pilot undid a reconnect for', async () => {
    await declineReconnects(['b']);
    await declineReconnects(['a', 'b']);
    expect([...(await loadDeclinedReconnects())]).toEqual(['a', 'b']);
  });
});
