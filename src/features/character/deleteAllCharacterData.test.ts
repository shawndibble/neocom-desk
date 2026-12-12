// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { seedCharacter as seedCharacterRow, seedGrant as seedGrantFor } from '@/test/seed';
import {
  DATABASE_DELETE_TIMEOUT_MS,
  deleteAllLocalData,
  leaveAllCommunities,
  loadAllCommunities,
  purgeAllRemoteCharacterData,
} from './deleteAllCharacterData';

const syncMock = vi.hoisted(() => ({
  clearCharacterSyncBookkeeping: vi.fn(async () => {}),
  purgeCharacterRemoteData: vi.fn<(characterId: number) => Promise<void>>(async () => {}),
  triggerSync: vi.fn(async () => {}),
  signOutOfSync: vi.fn(async () => {}),
  haltSync: vi.fn(async () => {}),
}));
vi.mock('@/sync', () => syncMock);
const communityMock = vi.hoisted(() => ({
  loadMyCommunities: vi.fn<(characterId: number) => Promise<unknown[]>>(async () => []),
  leaveCommunity: vi.fn<(characterId: number, communityId: string) => Promise<void>>(
    async () => {}
  ),
  isCommunityAdmin: (community: { adminUid: string }, characterId: number) =>
    community.adminUid === `admin-${characterId}`,
}));
vi.mock('@/features/communities/communityStore', () => communityMock);
const pushMock = vi.hoisted(() => ({
  scheduleProjectionRebuild: Object.assign(vi.fn(), { cancel: vi.fn() }),
  unregisterProjectionRegistration: vi.fn(async () => {}),
}));
const alertsGrantMock = vi.hoisted(() => ({
  deleteAlertGrantsBestEffort: vi.fn<(characterIds: number[]) => Promise<void>>(async () => {}),
}));
vi.mock('@/features/notifications/alertsGrant', () => alertsGrantMock);
const playerMock = vi.hoisted(() => ({
  unlinkPlayerCharacter: vi.fn<(characterId: number) => Promise<void>>(async () => {}),
}));
vi.mock('@/features/corpTaxBook/playerApi', () => playerMock);
vi.mock('@/features/notifications/projectionRebuildScheduler', () => ({
  scheduleProjectionRebuild: pushMock.scheduleProjectionRebuild,
}));
vi.mock('@/features/notifications/projectionUpload', () => ({
  unregisterProjectionRegistration: pushMock.unregisterProjectionRegistration,
}));

async function seedCharacter(characterId: number): Promise<void> {
  await seedCharacterRow(characterId);
  await seedGrantFor(characterId, [], { expiresAt: Date.now() + 100_000 });
  await db.skillPlans.add({
    id: `plan-${characterId}`,
    characterId,
    name: 'Plan',
    entries: [],
    remapCount: 1,
    updatedAt: 1,
  });
}

beforeEach(async () => {
  vi.clearAllMocks();
  if (!db.isOpen()) await db.open();
  syncMock.purgeCharacterRemoteData.mockImplementation(async () => {});
  playerMock.unlinkPlayerCharacter.mockImplementation(async () => {});
  await Promise.all([
    db.characters.clear(),
    db.tokens.clear(),
    db.skillPlans.clear(),
    db.settings.clear(),
  ]);
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
});

describe('purgeAllRemoteCharacterData', () => {
  it('purges every character’s remote data one at a time, while its token is still here', async () => {
    await seedCharacter(1);
    await seedCharacter(2);
    let inFlight = 0;
    syncMock.purgeCharacterRemoteData.mockImplementation(async (id) => {
      expect(++inFlight).toBe(1);
      expect(await db.tokens.get(id)).toBeDefined();
      await Promise.resolve();
      inFlight--;
    });

    const unpurged = await purgeAllRemoteCharacterData();

    expect(syncMock.purgeCharacterRemoteData.mock.calls.map(([id]) => id)).toEqual([1, 2]);
    expect(unpurged).toEqual([]);
    expect(alertsGrantMock.deleteAlertGrantsBestEffort.mock.calls).toEqual([[[1]], [[2]]]);
  });

  it('returns the characters whose purge failed, keeps going, and deletes nothing locally', async () => {
    await seedCharacter(1);
    await seedCharacter(2);
    await seedCharacter(3);
    syncMock.purgeCharacterRemoteData.mockImplementation(async (id) => {
      if (id === 2) throw new Error('refresh failed');
    });

    const unpurged = await purgeAllRemoteCharacterData();

    expect(unpurged).toEqual([2]);
    expect(syncMock.purgeCharacterRemoteData).toHaveBeenCalledTimes(3);
    expect(await db.characters.count()).toBe(3);
    expect(await db.tokens.count()).toBe(3);
  });

  it('unlinks each character from its Player while its token is still here', async () => {
    await seedCharacter(1);
    await seedCharacter(2);
    playerMock.unlinkPlayerCharacter.mockImplementation(async (id) => {
      expect(await db.tokens.get(id)).toBeDefined();
    });

    await purgeAllRemoteCharacterData();

    expect(playerMock.unlinkPlayerCharacter.mock.calls).toEqual([[1], [2]]);
  });

  it('does not count a failed unlink as an unpurged character', async () => {
    await seedCharacter(1);
    playerMock.unlinkPlayerCharacter.mockRejectedValue(new Error('not deployed'));

    expect(await purgeAllRemoteCharacterData()).toEqual([]);
  });

  it('never pushes local edits, which would put the purged data back', async () => {
    await seedCharacter(1);

    await purgeAllRemoteCharacterData();

    expect(syncMock.triggerSync).not.toHaveBeenCalled();
  });

  it('halts syncing before the first purge, so none can push purged rows back', async () => {
    await seedCharacter(1);
    syncMock.purgeCharacterRemoteData.mockImplementation(async () => {
      expect(syncMock.haltSync).toHaveBeenCalled();
    });

    await purgeAllRemoteCharacterData();

    expect(syncMock.purgeCharacterRemoteData).toHaveBeenCalledOnce();
  });
});

describe('deleteAllLocalData', () => {
  it('deletes every table’s rows from this device', async () => {
    await seedCharacter(1);
    await seedCharacter(2);
    await db.settings.put({ key: 'theme', value: 'dark' });
    await db.settings.put({ key: 'sync.marketHub', value: 60003760 });

    await deleteAllLocalData(true);
    await db.open();

    expect(await db.characters.count()).toBe(0);
    expect(await db.tokens.count()).toBe(0);
    expect(await db.skillPlans.count()).toBe(0);
    expect(await db.settings.count()).toBe(0);
  });

  it('deletes the app’s other IndexedDB databases', async () => {
    await new Promise<void>((resolve) => {
      const request = indexedDB.open('firebaseLocalStorageDb');
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
    });

    await deleteAllLocalData(true);

    const names = (await indexedDB.databases()).map((info) => info.name);
    expect(names).not.toContain('firebaseLocalStorageDb');
  });

  it('clears web storage', async () => {
    localStorage.setItem('neocom.deviceId', 'device-1');
    sessionStorage.setItem('loginReturnTo', '/skills');

    await deleteAllLocalData(true);

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('deletes runtime caches but keeps the precached app shell', async () => {
    const names = ['workbox-precache-v2-https://example.test/', 'dogma-engine-v3'];
    const deleted: string[] = [];
    vi.stubGlobal('caches', {
      keys: async () => names,
      delete: async (name: string) => {
        deleted.push(name);
        return true;
      },
    });
    try {
      await deleteAllLocalData(true);
    } finally {
      vi.unstubAllGlobals();
    }

    expect(deleted).toEqual(['dogma-engine-v3']);
  });

  it('unregisters push and signs out before the stores go', async () => {
    await seedCharacter(1);
    const storesStillThere = async () => (await db.characters.count()) > 0;
    pushMock.unregisterProjectionRegistration.mockImplementationOnce(async () => {
      expect(await storesStillThere()).toBe(true);
    });
    const signedOutWithStores: boolean[] = [];
    syncMock.signOutOfSync.mockImplementationOnce(async () => {
      signedOutWithStores.push(await storesStillThere());
    });

    await deleteAllLocalData(true);

    expect(pushMock.scheduleProjectionRebuild.cancel).toHaveBeenCalled();
    expect(pushMock.unregisterProjectionRegistration).toHaveBeenCalledOnce();
    expect(signedOutWithStores).toEqual([true]);
  });

  it('never pushes and never purges again; the remote side is purgeAllRemoteCharacterData’s job', async () => {
    await seedCharacter(1);

    await deleteAllLocalData(true);

    expect(syncMock.triggerSync).not.toHaveBeenCalled();
    expect(syncMock.purgeCharacterRemoteData).not.toHaveBeenCalled();
  });

  it('halts syncing before signing out, so no debounce re-mints a session', async () => {
    await seedCharacter(1);
    const order: string[] = [];
    syncMock.haltSync.mockImplementationOnce(async () => {
      order.push('halt');
    });
    syncMock.signOutOfSync.mockImplementationOnce(async () => {
      order.push('signOut');
    });

    await deleteAllLocalData(true);

    expect(order).toEqual(['halt', 'signOut']);
  });

  it('fails, with every login already gone, when the database delete never finishes', async () => {
    await seedCharacter(1);
    const remove = vi.spyOn(db, 'delete').mockReturnValue(new Promise(() => {}) as never);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      let settled = false;
      const done = deleteAllLocalData(true).finally(() => {
        settled = true;
      });
      const failed = expect(done).rejects.toThrow(/blocked/);
      while (!settled) await vi.advanceTimersByTimeAsync(DATABASE_DELETE_TIMEOUT_MS);
      await failed;
    } finally {
      vi.useRealTimers();
      remove.mockRestore();
    }

    expect(await db.tokens.count()).toBe(0);
  });

  it('skips the Firebase sign-out when sync is not configured', async () => {
    await seedCharacter(1);

    await deleteAllLocalData(false);

    expect(syncMock.signOutOfSync).not.toHaveBeenCalled();
    expect(syncMock.haltSync).not.toHaveBeenCalled();
  });
});

describe('Communities on Delete all data', () => {
  const community = (id: string, adminUid = 'someone') => ({ id, name: `Com ${id}`, adminUid });

  beforeEach(() => {
    communityMock.loadMyCommunities.mockReset();
    communityMock.leaveCommunity.mockReset();
    communityMock.leaveCommunity.mockImplementation(async () => {});
  });

  it('lists every Community of every Character, flagging the ones it administers', async () => {
    await seedCharacter(1);
    await seedCharacter(2);
    communityMock.loadMyCommunities.mockImplementation(async (id) =>
      id === 1 ? [community('a'), community('b', 'admin-1')] : [community('a')]
    );
    expect(await loadAllCommunities()).toEqual([
      { characterId: 1, communityId: 'a', name: 'Com a', administered: false },
      { characterId: 1, communityId: 'b', name: 'Com b', administered: true },
      { characterId: 2, communityId: 'a', name: 'Com a', administered: false },
    ]);
  });

  it('treats a Character whose Communities cannot be read as having none', async () => {
    await seedCharacter(1);
    communityMock.loadMyCommunities.mockRejectedValue(new Error('offline'));
    expect(await loadAllCommunities()).toEqual([]);
  });

  it('leaves each non-admin Community once per Character while its token is still here', async () => {
    await seedCharacter(1);
    await seedCharacter(2);
    communityMock.leaveCommunity.mockImplementation(async (id) => {
      expect(await db.tokens.get(id)).toBeDefined();
    });
    const failed = await leaveAllCommunities([
      { characterId: 1, communityId: 'a', name: 'A', administered: false },
      { characterId: 1, communityId: 'b', name: 'B', administered: true },
      { characterId: 2, communityId: 'a', name: 'A', administered: false },
    ]);
    expect(failed).toEqual([]);
    expect(communityMock.leaveCommunity.mock.calls).toEqual([
      [1, 'a'],
      [2, 'a'],
    ]);
  });

  it('keeps going past a failed leave and reports its Character once', async () => {
    communityMock.leaveCommunity.mockImplementation(async (id) => {
      if (id === 1) throw new Error('offline');
    });
    const failed = await leaveAllCommunities([
      { characterId: 1, communityId: 'a', name: 'A', administered: false },
      { characterId: 1, communityId: 'b', name: 'B', administered: false },
      { characterId: 2, communityId: 'a', name: 'A', administered: false },
    ]);
    expect(failed).toEqual([1]);
    expect(communityMock.leaveCommunity).toHaveBeenCalledWith(2, 'a');
  });
});
