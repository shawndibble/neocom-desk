import { beforeEach, describe, expect, it, vi } from 'vitest';

const roles = vi.fn();
const history = vi.fn();
const titles = vi.fn();
const memberTitles = vi.fn();
const tracking = vi.fn();
const memberIds = vi.fn();
const miners = vi.fn();
vi.mock('./taxBook/bookClient', () => ({ readBookMiners: (...a: unknown[]) => miners(...a) }));
vi.mock('./members', () => ({
  loadCorporationCeoId: async () => 1,
  loadCorporationMemberTracking: (...a: unknown[]) => tracking(...a),
  loadCorporationMemberIds: (...a: unknown[]) => memberIds(...a),
  toMemberActivity: (rows: { character_id: number; logoff_date?: string }[]) =>
    rows.map((r) => ({
      characterId: r.character_id,
      logonMs: null,
      logoffMs: r.logoff_date ? Date.parse(r.logoff_date) : null,
      startMs: null,
      shipTypeId: null,
      locationId: null,
    })),
  loadCorporationMemberRoles: (...a: unknown[]) => roles(...a),
  toMemberRoles: (rows: { character_id: number; roles?: string[] }[]) =>
    new Map(rows.map((r) => [r.character_id, r.roles ?? []])),
}));
vi.mock('@/esi/cache', () => ({
  conditionalFetch: (fn: unknown) => ({ fetchLive: fn, conditional: fn }),
  conditionalPagedFetch: (fn: unknown) => ({ fetchLive: fn, conditional: fn }),
}));
vi.mock('./corpRead', () => ({
  CorpReadFailed: class extends Error {},
  loadCorpPaginatedWithCacheStatus: (...a: unknown[]) => history(...a),
  loadCorpWithCacheStatus: (_c: number, _o: number, key: string) =>
    key === 'titles' ? titles() : memberTitles(),
}));
vi.mock('@/features/character/names', () => ({
  resolveNames: async (ids: number[]) => new Map(ids.map((id) => [id, `n${id}`])),
}));

import { loadRoleAudit, toMemberTitleNames } from './roleAudit';

const ok = <T>(data: T) => ({
  cached: { data, fetchedAt: new Date(1000), fromCache: false },
  needsReauth: false,
});
const none = { cached: null, needsReauth: false };

beforeEach(() => {
  vi.clearAllMocks();
  roles.mockResolvedValue(
    ok([
      { character_id: 1, roles: ['Director', 'Auditor'] },
      { character_id: 2, roles: ['Auditor'] },
      { character_id: 3 },
    ])
  );
  history.mockResolvedValue(
    ok([
      {
        changed_at: '2026-10-19T00:00:00Z',
        character_id: 1,
        issuer_id: 9,
        role_type: 'roles',
        old_roles: [],
        new_roles: ['Director'],
      },
    ])
  );
  titles.mockResolvedValue(ok([{ title_id: 1, name: 'CEO' }, { title_id: 2 }]));
  memberTitles.mockResolvedValue(ok([{ character_id: 1, titles: [1, 2] }]));
  tracking.mockResolvedValue(ok([{ character_id: 1, logoff_date: new Date().toISOString() }]));
  memberIds.mockResolvedValue(ok([1, 2, 3]));
  miners.mockResolvedValue([]);
});

describe('loadRoleAudit', () => {
  it('keeps only members with a sensitive role, with titles when asked', async () => {
    const result = await loadRoleAudit(7, 98, { withTitles: true });
    if (!('data' in result)) throw new Error('expected data');
    expect(result.data.holders).toEqual([{ characterId: 1, roles: ['Director'], titles: ['CEO'] }]);
    expect(result.data.ceoId).toBe(1);
    expect(result.data.titlesKnown).toBe(true);
    expect(result.data.changes).toHaveLength(1);
    expect(result.data.names.get(9)).toBe('n9');
  });

  it('flags a dark holder whose Player main left the corp', async () => {
    tracking.mockResolvedValue(ok([{ character_id: 1, logoff_date: '2020-01-01T00:00:00Z' }]));
    miners.mockResolvedValue([{ mainCharacterId: 50, characterIds: [50, 1] }]);
    const result = await loadRoleAudit(7, 98, { withTitles: false });
    if (!('data' in result)) throw new Error('expected data');
    expect(result.data.risks?.get(1)).toMatchObject({ mainLeftId: 50 });
    expect(result.data.risks?.get(1)?.darkDays).toBeGreaterThan(30);
    expect(result.data.names.get(50)).toBe('n50');
  });

  it('skips the main-left rule when the member list could not be read', async () => {
    memberIds.mockResolvedValue(none);
    miners.mockResolvedValue([{ mainCharacterId: 50, characterIds: [50, 1] }]);
    const result = await loadRoleAudit(7, 98, { withTitles: false });
    if (!('data' in result)) throw new Error('expected data');
    expect(result.data.risks?.get(1)).toBeUndefined();
  });

  it('reads no titles for the widget', async () => {
    const result = await loadRoleAudit(7, 98, { withTitles: false });
    if (!('data' in result)) throw new Error('expected data');
    expect(titles).not.toHaveBeenCalled();
    expect(result.data.titlesKnown).toBe(false);
  });

  it('degrades history to null, and asks for a grant or throws when roles fail', async () => {
    history.mockResolvedValue(none);
    const result = await loadRoleAudit(7, 98, { withTitles: false });
    expect('data' in result && result.data.changes).toBeNull();
    roles.mockResolvedValue({ cached: null, needsReauth: true });
    expect(await loadRoleAudit(7, 98, { withTitles: false })).toEqual({ needsReauth: true });
    roles.mockResolvedValue(none);
    await expect(loadRoleAudit(7, 98, { withTitles: false })).rejects.toThrow('member roles');
  });
});

describe('toMemberTitleNames', () => {
  it('drops unnamed titles', () => {
    const map = toMemberTitleNames(
      [{ title_id: 1, name: ' CEO ' }, { title_id: 2 }],
      [{ character_id: 1, titles: [1, 2, 3] }]
    );
    expect(map.get(1)).toEqual(['CEO']);
  });
});
