import { beforeEach, describe, expect, it, vi } from 'vitest';

const tokens: { characterId: number; scopes: string[] }[] = [];
const cache = new Map<string, unknown>();

vi.mock('@/db', () => ({
  db: {
    characters: {
      toArray: () =>
        Promise.resolve(
          tokens.map((t) => ({ characterId: t.characterId, name: `Pilot ${t.characterId}` }))
        ),
    },
    tokens: { toArray: () => Promise.resolve(tokens) },
  },
}));
vi.mock('@/esi/cache', () => ({
  conditionalFetch: () => ({ fetchLive: () => undefined, conditional: undefined }),
  loadWithCacheStatus: (characterId: number, key: string) => {
    const data = cache.get(`${characterId}:${key}`);
    if (data === 'reauth') return Promise.resolve({ cached: null, needsReauth: true });
    if (data === 'boom') return Promise.reject(new Error('boom'));
    return Promise.resolve({
      cached:
        data === undefined
          ? null
          : {
              data,
              fetchedAt: new Date(Number(String(characterId).slice(-1)) * 1000),
              fromCache: false,
            },
      needsReauth: false,
    });
  },
}));
vi.mock('@/features/character/names', () => ({
  resolveNames: () => Promise.resolve(new Map([[500001, 'Caldari State']])),
}));

const { FW_SCOPE, loadFactionWarfareWidget, loadFwStats } = await import('./factionWarfare');

const stats = (faction?: number) => ({
  ...(faction === undefined ? {} : { faction_id: faction, current_rank: 2, highest_rank: 3 }),
  kills: { yesterday: 1, last_week: 4, total: 40 },
  victory_points: { yesterday: 10, last_week: 70, total: 700 },
});

beforeEach(() => {
  tokens.length = 0;
  cache.clear();
});

describe('loadFactionWarfareWidget', () => {
  it('reads each Character: enlisted rows, not enlisted, missing Permission, failed', async () => {
    tokens.push(
      { characterId: 1, scopes: [FW_SCOPE] },
      { characterId: 2, scopes: [FW_SCOPE] },
      { characterId: 3, scopes: [] },
      { characterId: 4, scopes: [FW_SCOPE] },
      { characterId: 5, scopes: [FW_SCOPE] }
    );
    cache.set('1:fwStats', stats(500001));
    cache.set('2:fwStats', stats());
    cache.set('5:fwStats', 'boom');
    const data = await loadFactionWarfareWidget();
    expect(data.characters.map((c) => c.status)).toEqual([
      'enlisted',
      'notEnlisted',
      'needsPermission',
      'failed',
      'failed',
    ]);
    expect(data.rows).toHaveLength(1);
    expect(data.rows[0]).toMatchObject({
      characterId: 1,
      characterName: 'Pilot 1',
      factionName: 'Caldari State',
      currentRank: 2,
      victoryPoints: { lastWeek: 70 },
    });
    expect(data.fetchedAt).toEqual(new Date(1000));
  });

  it('treats a token refused by ESI as needing the Permission', async () => {
    tokens.push({ characterId: 1, scopes: [FW_SCOPE] });
    cache.set('1:fwStats', 'reauth');
    const data = await loadFactionWarfareWidget();
    expect(data.characters[0]!.status).toBe('needsPermission');
    expect(data.fetchedAt).toBeNull();
  });
});

describe('loadFwStats', () => {
  it("reads one Character's enlistment, and nothing without the Permission or enlistment", async () => {
    tokens.push(
      { characterId: 1, scopes: [FW_SCOPE] },
      { characterId: 2, scopes: [FW_SCOPE] },
      { characterId: 3, scopes: [] }
    );
    cache.set('1:fwStats', stats(500001));
    cache.set('2:fwStats', stats());
    cache.set('3:fwStats', stats(500001));
    expect(await loadFwStats(1)).toMatchObject({ factionId: 500001 });
    expect(await loadFwStats(2)).toBeNull();
    expect(await loadFwStats(3)).toBeNull();
  });
});
