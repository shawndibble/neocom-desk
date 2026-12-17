import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchCorpLosses,
  fetchHullLosses,
  fetchKillmailHash,
  fetchRegionRecentKills,
  REGION_PAGE_SIZE,
  fetchSystemRecentKills,
  parseHullLosses,
  parseRegionKills,
  parseSystemKills,
  systemZkillUrl,
} from './zkillboard';

const NO_HEADERS = { signal: expect.any(AbortSignal) };

const VICTIM = {
  ship_type_id: 626,
  items: [{ item_type_id: 100, flag: 27, quantity_destroyed: 1, singleton: 0 }],
};

describe('parseHullLosses', () => {
  it('reads the hash-only shape, with no victim or time', () => {
    const losses = parseHullLosses([
      { killmail_id: 7, zkb: { hash: 'aa', fittedValue: 1000, totalValue: 5000 } },
    ]);
    expect(losses).toEqual([{ killmailId: 7, hash: 'aa', time: null, victim: null }]);
  });

  it('reads an inline killmail body, victim and time included', () => {
    const losses = parseHullLosses([
      {
        killmail_id: 8,
        killmail_time: '2026-09-01T12:00:00Z',
        victim: VICTIM,
        zkb: { hash: 'bb', totalValue: 5000 },
      },
    ]);
    expect(losses).toEqual([
      { killmailId: 8, hash: 'bb', time: '2026-09-01T12:00:00Z', victim: VICTIM },
    ]);
  });

  it('keeps the most recent entries only, newest first', () => {
    const body = [1, 5, 3, 4, 2].map((id) => ({ killmail_id: id, zkb: { hash: `h${id}` } }));
    expect(parseHullLosses(body, 3).map((loss) => loss.killmailId)).toEqual([5, 4, 3]);
  });

  it('drops malformed entries and a victim without a hull', () => {
    const losses = parseHullLosses([
      null,
      { killmail_id: 'x', zkb: { hash: 'a' } },
      { killmail_id: 9 },
      { killmail_id: 10, zkb: { hash: 'c' }, victim: { items: [] } },
    ]);
    expect(losses).toEqual([{ killmailId: 10, hash: 'c', time: null, victim: null }]);
  });

  it('reads anything but an array as no losses', () => {
    expect(parseHullLosses({ error: 'nope' })).toEqual([]);
  });
});

describe('fetchHullLosses', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubFetch(response: Partial<Response> | Error) {
    const fetchMock = vi.fn(() =>
      response instanceof Error ? Promise.reject(response) : Promise.resolve(response as Response)
    );
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it("asks zKillboard's losses API for the hull, with no custom headers", async () => {
    const fetchMock = stubFetch({
      ok: true,
      status: 200,
      json: () => Promise.resolve([{ killmail_id: 1, zkb: { hash: 'a' } }]),
    });
    const result = await fetchHullLosses(626);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://zkillboard.com/api/losses/shipTypeID/626/',
      NO_HEADERS
    );
    expect(result).toEqual({
      ok: true,
      losses: [{ killmailId: 1, hash: 'a', time: null, victim: null }],
    });
  });

  it('fails with the cause: rate limit, error status, bad JSON, wrong shape, network', async () => {
    stubFetch({ ok: false, status: 429, json: () => Promise.resolve([]) });
    expect(await fetchHullLosses(626)).toEqual({ ok: false, losses: [], reason: 'rate-limited' });

    stubFetch({ ok: false, status: 500, json: () => Promise.resolve([]) });
    expect(await fetchHullLosses(626)).toEqual({ ok: false, losses: [], reason: 'http' });

    stubFetch({ ok: true, status: 200, json: () => Promise.reject(new SyntaxError('empty')) });
    expect(await fetchHullLosses(626)).toEqual({ ok: false, losses: [], reason: 'parse' });

    stubFetch({ ok: true, status: 200, json: () => Promise.resolve({ error: 'x' }) });
    expect(await fetchHullLosses(626)).toEqual({ ok: false, losses: [], reason: 'parse' });

    stubFetch(new TypeError('network'));
    expect(await fetchHullLosses(626)).toEqual({ ok: false, losses: [], reason: 'offline' });
  });
});

const SYSTEM_KILL = {
  attackers: [
    { character_id: 1, ship_type_id: 17720, weapon_type_id: 2921, final_blow: true },
    { character_id: 2, ship_type_id: 17722, weapon_type_id: 47702 },
  ],
  killmail_id: 138801220,
  killmail_time: '2026-09-30T04:55:10Z',
  solar_system_id: 30002813,
  victim: { ship_type_id: 670, items: [] },
  zkb: { locationID: 50014002, hash: 'e3dc', npc: false, labels: ['pvp', 'loc:lowsec'] },
};

describe('parseSystemKills', () => {
  it("reads each kill's time, location and attacker ships and weapons", () => {
    expect(parseSystemKills([SYSTEM_KILL])).toMatchObject([
      {
        killmailId: 138801220,
        time: Date.parse('2026-09-30T04:55:10Z'),
        locationId: 50014002,
        attackers: [
          { shipTypeId: 17720, weaponTypeId: 2921 },
          { shipTypeId: 17722, weaponTypeId: 47702 },
        ],
      },
    ]);
  });

  it('keeps who died and who attacked, and the loss value (issue #5929)', () => {
    const entry = {
      ...SYSTEM_KILL,
      victim: { character_id: 9, corporation_id: 8, alliance_id: 7, ship_type_id: 648 },
      attackers: [
        {
          ship_type_id: 17720,
          weapon_type_id: 2921,
          character_id: 1,
          corporation_id: 2,
          final_blow: true,
          damage_done: 500,
        },
        { ship_type_id: 17722 },
      ],
      zkb: { ...SYSTEM_KILL.zkb, totalValue: 412000000 },
    };
    expect(parseSystemKills([entry])[0]).toMatchObject({
      victim: { characterId: 9, corporationId: 8, allianceId: 7, shipTypeId: 648 },
      value: 412000000,
      attackers: [
        {
          shipTypeId: 17720,
          weaponTypeId: 2921,
          characterId: 1,
          corporationId: 2,
          finalBlow: true,
        },
        { shipTypeId: 17722 },
      ],
    });
    expect(parseSystemKills([entry])[0]?.attackers[1]).not.toHaveProperty('characterId');
  });

  it('drops NPC kills', () => {
    const npc = { ...SYSTEM_KILL, killmail_id: 2, zkb: { ...SYSTEM_KILL.zkb, npc: true } };
    expect(parseSystemKills([npc, SYSTEM_KILL]).map((kill) => kill.killmailId)).toEqual([
      138801220,
    ]);
  });

  it('keeps a kill with no location or attackers, and drops one with no id or time', () => {
    const bare = { killmail_id: 3, killmail_time: '2026-09-30T05:00:00Z', zkb: {} };
    expect(parseSystemKills([bare])).toEqual([
      { killmailId: 3, time: Date.parse('2026-09-30T05:00:00Z'), locationId: null, attackers: [] },
    ]);
    expect(
      parseSystemKills([
        { killmail_time: '2026-09-30T05:00:00Z' },
        { killmail_id: 4 },
        { killmail_id: 5, killmail_time: 'not a date' },
        null,
      ])
    ).toEqual([]);
  });

  it("reads the victim's in-system position when every axis is a number", () => {
    const at = { x: -1.1e12, y: 1.7e11, z: -6.5e11 };
    const placed = { ...SYSTEM_KILL, victim: { ...SYSTEM_KILL.victim, position: at } };
    const partial = { ...placed, victim: { ...placed.victim, position: { x: 1, y: 2 } } };
    expect(parseSystemKills([placed, partial]).map((kill) => kill.position)).toEqual([
      at,
      undefined,
    ]);
  });

  it('reads anything but an array as no kills', () => {
    expect(parseSystemKills({ error: 'nope' })).toEqual([]);
  });
});

describe('fetchSystemRecentKills', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubFetch(response: Partial<Response> | Error) {
    const fetchMock = vi.fn(() =>
      response instanceof Error ? Promise.reject(response) : Promise.resolve(response as Response)
    );
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it("asks zKillboard for the system's last hour, with no custom headers", async () => {
    const fetchMock = stubFetch({
      ok: true,
      status: 200,
      json: () => Promise.resolve([SYSTEM_KILL]),
    });
    const result = await fetchSystemRecentKills(30002813);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://zkillboard.com/api/kills/systemID/30002813/pastSeconds/3600/',
      NO_HEADERS
    );
    expect(result.ok && result.kills.map((kill) => kill.killmailId)).toEqual([138801220]);
  });

  it('keeps a day window and an hour window of one system apart', async () => {
    const fetchMock = stubFetch({
      ok: true,
      status: 200,
      json: () => Promise.resolve([SYSTEM_KILL]),
    });
    await Promise.all([fetchSystemRecentKills(30002813), fetchSystemRecentKills(30002813, 86400)]);
    expect(fetchMock.mock.calls.map((call: unknown[]) => call[0]).sort()).toEqual([
      'https://zkillboard.com/api/kills/systemID/30002813/pastSeconds/3600/',
      'https://zkillboard.com/api/kills/systemID/30002813/pastSeconds/86400/',
    ]);
  });

  it('fails with the cause on a rate limit, an unreadable body or a network error', async () => {
    stubFetch({ ok: false, status: 429, json: () => Promise.resolve([]) });
    expect(await fetchSystemRecentKills(1)).toEqual({ ok: false, reason: 'rate-limited' });

    stubFetch({ ok: true, status: 200, json: () => Promise.reject(new SyntaxError('empty')) });
    expect(await fetchSystemRecentKills(1)).toEqual({ ok: false, reason: 'parse' });

    stubFetch({ ok: true, status: 200, json: () => Promise.resolve({ error: 'x' }) });
    expect(await fetchSystemRecentKills(1)).toEqual({ ok: false, reason: 'parse' });

    stubFetch(new TypeError('network'));
    expect(await fetchSystemRecentKills(1)).toEqual({ ok: false, reason: 'offline' });
  });
});

describe('parseRegionKills', () => {
  it('groups player kills by the system they happened in', () => {
    const other = { ...SYSTEM_KILL, killmail_id: 2, solar_system_id: 30000142 };
    const sameSystem = { ...SYSTEM_KILL, killmail_id: 3 };
    const byId = parseRegionKills([SYSTEM_KILL, other, sameSystem]);
    expect([...byId.keys()]).toEqual([30002813, 30000142]);
    expect(byId.get(30002813)?.map((kill) => kill.killmailId)).toEqual([138801220, 3]);
    expect(byId.get(30000142)?.map((kill) => kill.killmailId)).toEqual([2]);
  });

  it('drops NPC kills and kills with no system', () => {
    const npc = { ...SYSTEM_KILL, killmail_id: 2, zkb: { ...SYSTEM_KILL.zkb, npc: true } };
    const noSystem = { ...SYSTEM_KILL, killmail_id: 3, solar_system_id: undefined };
    expect([...parseRegionKills([npc, noSystem]).keys()]).toEqual([]);
  });

  it('reads anything but an array as no kills', () => {
    expect(parseRegionKills({ error: 'nope' }).size).toBe(0);
  });
});

describe('fetchRegionRecentKills', () => {
  afterEach(() => vi.unstubAllGlobals());

  const page = (count: number, firstId = 1) =>
    Array.from({ length: count }, (_, i) => ({ ...SYSTEM_KILL, killmail_id: firstId + i }));

  function stubPages(pages: unknown[]) {
    const fetchMock = vi.fn((url: string) => {
      const n = Number(/\/page\/(\d+)\//.exec(url)?.[1] ?? 1);
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve(pages[n - 1] ?? []),
      } as Response);
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it("asks zKillboard for the region's last hour, with no custom headers", async () => {
    const fetchMock = stubPages([[SYSTEM_KILL]]);
    const result = await fetchRegionRecentKills(10000002);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://zkillboard.com/api/kills/regionID/10000002/pastSeconds/3600/',
      NO_HEADERS
    );
    expect(result.ok && result.bySystem.get(30002813)).toHaveLength(1);
  });

  it('reads the next page while a page comes back full, so nothing is cut off', async () => {
    const fetchMock = stubPages([
      page(REGION_PAGE_SIZE),
      page(REGION_PAGE_SIZE, 5000),
      page(2, 9000),
    ]);
    const result = await fetchRegionRecentKills(10000002);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenLastCalledWith(
      'https://zkillboard.com/api/kills/regionID/10000002/pastSeconds/3600/page/3/',
      NO_HEADERS
    );
    expect(result.ok && result.bySystem.get(30002813)).toHaveLength(2 * REGION_PAGE_SIZE + 2);
  });

  it('counts a kill once when it shows on two pages', async () => {
    stubPages([page(REGION_PAGE_SIZE), page(3, REGION_PAGE_SIZE)]);
    const result = await fetchRegionRecentKills(1);
    expect(result.ok && result.bySystem.get(30002813)).toHaveLength(REGION_PAGE_SIZE + 2);
  });

  it('fails when the pages never end, rather than show a cut-off hour', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve(page(REGION_PAGE_SIZE)),
        } as Response)
      )
    );
    expect(await fetchRegionRecentKills(1)).toEqual({ ok: false, reason: 'parse' });
  });

  it('fails on an error body, rather than read it as no kills', async () => {
    stubPages([{ error: 'nope' }]);
    expect(await fetchRegionRecentKills(1)).toEqual({ ok: false, reason: 'parse' });
  });

  it('fails when any page fails, rather than show a partial hour', async () => {
    let call = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        call += 1;
        return Promise.resolve({
          ok: call === 1,
          status: call === 1 ? 200 : 429,
          json: () => Promise.resolve(page(REGION_PAGE_SIZE)),
        } as Response);
      })
    );
    expect(await fetchRegionRecentKills(1)).toEqual({ ok: false, reason: 'rate-limited' });
  });

  it('fails on a network error or an unreadable body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('network')))
    );
    expect(await fetchRegionRecentKills(1)).toEqual({ ok: false, reason: 'offline' });
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({ ok: true, json: () => Promise.reject(new SyntaxError('x')) } as Response)
      )
    );
    expect(await fetchRegionRecentKills(1)).toEqual({ ok: false, reason: 'parse' });
  });
});

describe('systemZkillUrl', () => {
  it("links zKillboard's system page", () => {
    expect(systemZkillUrl(30002813)).toBe('https://zkillboard.com/system/30002813/');
  });
});
function hangingFetch() {
  return vi.fn(
    (_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      })
  );
}

describe('fetchKillmailHash', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function stubResponse(response: Response | Error) {
    const fetchMock = vi.fn(() =>
      response instanceof Error ? Promise.reject(response) : Promise.resolve(response)
    );
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it("reads the hash from zKillboard's killID list", async () => {
    const fetchMock = stubResponse(Response.json([{ killmail_id: 7, zkb: { hash: 'abc123' } }]));
    expect(await fetchKillmailHash(7)).toEqual({ status: 'ok', hash: 'abc123' });
    expect(fetchMock).toHaveBeenCalledWith('https://zkillboard.com/api/killID/7/', NO_HEADERS);
  });

  it('says not-found for a 404 and for a list with no kill in it', async () => {
    stubResponse(new Response(null, { status: 404 }));
    expect(await fetchKillmailHash(7)).toEqual({ status: 'not-found' });
    stubResponse(Response.json([]));
    expect(await fetchKillmailHash(7)).toEqual({ status: 'not-found' });
    stubResponse(Response.json([{ killmail_id: 7 }]));
    expect(await fetchKillmailHash(7)).toEqual({ status: 'not-found' });
  });

  it('says unreachable for a network error, a server error and an unreadable body, never not-found', async () => {
    stubResponse(new TypeError('Failed to fetch'));
    expect(await fetchKillmailHash(7)).toEqual({ status: 'unreachable' });
    stubResponse(new Response(null, { status: 503 }));
    expect(await fetchKillmailHash(7)).toEqual({ status: 'unreachable' });
    stubResponse(new Response('<html>', { status: 200 }));
    expect(await fetchKillmailHash(7)).toEqual({ status: 'unreachable' });
  });

  it('says unreachable when zKillboard never answers, instead of waiting forever', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', hangingFetch());
    const lookup = fetchKillmailHash(7);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await lookup).toEqual({ status: 'unreachable' });
  });

  it('gives up on a hung losses request as a failed one', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', hangingFetch());
    const losses = fetchHullLosses(626);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await losses).toEqual({ ok: false, losses: [], reason: 'offline' });
  });
});

describe('parseEntityAutocomplete', () => {
  it('keeps corporations, alliances and characters and drops everything else', async () => {
    const { parseEntityAutocomplete } = await import('./zkillboard');
    expect(
      parseEntityAutocomplete([
        { id: 1, name: 'Star Tail Industuries', type: 'corporation' },
        { id: 2, name: 'Jita', type: 'solarSystem' },
        { id: 3, name: 'Bob', type: 'character' },
        { id: 'x', name: 'Bad', type: 'alliance' },
      ]).map((h) => h.id)
    ).toEqual([1, 3]);
    expect(parseEntityAutocomplete('nope')).toEqual([]);
  });
});

describe('fetchCorpLosses', () => {
  const NOW = Date.parse('2026-12-10T00:00:00Z');
  const DAY = 86_400_000;
  const entry = (id: number, time: string, ship: number) => ({
    killmail_id: id,
    killmail_time: time,
    victim: { ship_type_id: ship, items: [] },
    zkb: { hash: 'h', totalValue: 5000 },
  });
  const stubPages = (...pages: unknown[][]) => {
    const fetchMock = vi.fn();
    for (const body of pages) {
      fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve(body) });
    }
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  it('keeps losses inside the window and stops at the first older one', async () => {
    const fetchMock = stubPages([
      entry(1, '2026-12-09T00:00:00Z', 626),
      entry(2, '2026-01-01T00:00:00Z', 627),
    ]);
    const result = await fetchCorpLosses(98000001, NOW - 30 * DAY, new Set());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      ok: true,
      reachesBack: true,
      losses: [
        { killmailId: 1, shipTypeId: 626, value: 5000, time: Date.parse('2026-12-09T00:00:00Z') },
      ],
    });
  });

  it('stops at a stored killmail and skips it', async () => {
    const fetchMock = stubPages([
      entry(3, '2026-12-09T00:00:00Z', 626),
      entry(2, '2026-12-08T00:00:00Z', 626),
    ]);
    const result = await fetchCorpLosses(98000003, NOW - 30 * DAY, new Set([2]));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.ok && result.losses.map((l) => l.killmailId)).toEqual([3]);
  });

  it('reads the next page when a full page is all new, and gives up at the page cap', async () => {
    const full = (base: number) =>
      Array.from({ length: 200 }, (_, i) => entry(base + i, '2026-12-09T00:00:00Z', 626));
    const fetchMock = stubPages(full(1000), full(2000), full(3000), full(4000), full(5000));
    const result = await fetchCorpLosses(98000004, NOW - 30 * DAY, new Set());
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(result.ok && result.reachesBack).toBe(false);
    expect(result.ok && result.losses.length).toBe(1000);
  });

  it('reports the cause when zKillboard refuses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 429, json: () => Promise.resolve([]) })
    );
    expect(await fetchCorpLosses(98000002, 0, new Set())).toEqual({
      ok: false,
      reason: 'rate-limited',
    });
  });
});
