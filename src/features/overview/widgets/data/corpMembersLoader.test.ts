import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { HOUR_MS } from '@/lib/age';

const resolveCorpReadAccess = vi.fn();
const loadCorporationMemberTracking = vi.fn();
const loadCorporationMemberIds = vi.fn();
vi.mock('@/features/corp/corpReadAccess', () => ({
  resolveCorpReadAccess: (...a: unknown[]) => resolveCorpReadAccess(...a),
}));
vi.mock('@/features/corp/members', async (importActual) => ({
  ...(await importActual<typeof import('@/features/corp/members')>()),
  loadCorporationMemberTracking: (...a: unknown[]) => loadCorporationMemberTracking(...a),
  loadCorporationMemberIds: (...a: unknown[]) => loadCorporationMemberIds(...a),
}));
vi.mock('@/features/corp/rosterState', () => ({ readPreviousRoster: async () => undefined }));
vi.mock('@/features/character/names', () => ({ resolveNames: async () => new Map() }));

import { loadCorpMembers } from './corpFeedLoaders';

const CORPORATION_ID = 98000001;
const read = <T>(data: T) => ({
  cached: { data, fetchedAt: new Date(), fromCache: false },
  needsReauth: false,
});

beforeEach(() => {
  vi.clearAllMocks();
  resolveCorpReadAccess.mockResolvedValue({ corporationId: CORPORATION_ID, can: () => true });
  const logon = new Date(Date.now() - HOUR_MS).toISOString();
  loadCorporationMemberTracking.mockResolvedValue(
    read([{ character_id: 10, logon_date: logon, logoff_date: logon }])
  );
  loadCorporationMemberIds.mockResolvedValue(read([10]));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await db.corpLogins.clear();
});

describe('loadCorpMembers', () => {
  it('records the logons it reads in this browser and returns the history', async () => {
    const feed = await loadCorpMembers(1);
    const held = await db.corpLogins.where('corporationId').equals(CORPORATION_ID).toArray();
    expect(held.map((row) => row.characterId)).toEqual([10]);
    expect(feed.logins).toHaveLength(1);
    expect(feed.logins?.[0]?.corporationId).toBe(CORPORATION_ID);
  });

  it('still reads the members when the logons cannot be stored, and says why in the log', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(db, 'transaction').mockRejectedValue(new Error('quota'));
    const feed = await loadCorpMembers(1);
    expect(feed.readable).toBe(true);
    expect(feed.members).toHaveLength(1);
    expect(feed.logins).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      'Corp member logins could not be recorded',
      expect.any(Error)
    );
  });
});
