import { describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import {
  ALERTS_FLEET_SCOPE,
  ALERTS_SCOPE,
  type AlertGrantDoc,
  type AlertGrantStore,
} from './alertGrant.js';
import { releaseFleetOnlyGrant } from './fleetTrackingStore.js';

const grantDoc = (scopes: string[]): AlertGrantDoc => ({
  encryptedRefreshToken: 'x',
  clientId: 'c',
  enabledAt: 1,
  highWaterId: null,
  etag: null,
  seenTypes: [],
  status: 'active',
  scopes,
});

const grants = (doc: AlertGrantDoc | null): AlertGrantStore => ({
  get: async () => doc,
  getMany: async () => new Map(),
  set: async () => undefined,
  delete: async () => undefined,
});

const db = (othersTracked: boolean) =>
  ({
    collection: () => ({
      where: () => ({ limit: () => ({ get: async () => ({ empty: !othersTracked }) }) }),
    }),
  }) as unknown as Firestore;

describe('releaseFleetOnlyGrant', () => {
  it('drops a grant that holds only the fleet permission once nothing else is tracked', async () => {
    const drop = vi.fn(async () => undefined);
    expect(
      await releaseFleetOnlyGrant(db(false), grants(grantDoc([ALERTS_FLEET_SCOPE])), 7, drop)
    ).toBe(true);
    expect(drop).toHaveBeenCalledWith(7);
  });

  it('keeps it while another op of the Character is still tracked', async () => {
    const drop = vi.fn(async () => undefined);
    expect(
      await releaseFleetOnlyGrant(db(true), grants(grantDoc([ALERTS_FLEET_SCOPE])), 7, drop)
    ).toBe(false);
    expect(drop).not.toHaveBeenCalled();
  });

  it('never drops a grant that also holds alerts or other permissions', async () => {
    const drop = vi.fn(async () => undefined);
    expect(
      await releaseFleetOnlyGrant(
        db(false),
        grants(grantDoc([ALERTS_SCOPE, ALERTS_FLEET_SCOPE])),
        7,
        drop
      )
    ).toBe(false);
    expect(await releaseFleetOnlyGrant(db(false), grants(null), 7, drop)).toBe(false);
    expect(drop).not.toHaveBeenCalled();
  });
});
