import { describe, expect, it } from 'vitest';
import { VETTING_ZKILL_TIMEOUT_MS, parseZkillList, zkillVettingReader } from './vettingZkill.js';
import { VETTING_KILLS_PER_SIDE } from './vettingEngine.js';

const NOW = Date.parse('2026-11-30T12:00:00Z');
const PILOT = 2118000001;

const killmail = (patch: Record<string, unknown> = {}) => ({
  killmail_id: 100,
  killmail_time: '2026-11-25T10:00:00Z',
  solar_system_id: 30000142,
  victim: {
    character_id: 7001,
    corporation_id: 98000100,
    alliance_id: 99000100,
    ship_type_id: 587,
  },
  attackers: [
    {
      character_id: PILOT,
      corporation_id: 98000002,
      ship_type_id: 17738,
      final_blow: true,
    },
    { character_id: 7002, corporation_id: 98000001, alliance_id: 99000001, ship_type_id: 620 },
    { corporation_id: 1000125, ship_type_id: 11 },
  ],
  zkb: { totalValue: 612_400_000 },
  ...patch,
});

describe('parseZkillList', () => {
  it('reads a kill: the victim opposes, the other attackers fly alongside', () => {
    const [row] = parseZkillList([killmail()], PILOT, 'kill', NOW);
    expect(row?.kill).toEqual({
      killmailId: 100,
      at: '2026-11-25T10:00:00.000Z',
      side: 'kill',
      shipTypeId: 17738,
      systemId: 30000142,
      value: 612_400_000,
      solo: false,
      partyId: 7001,
      opposing: { characterIds: [7001], corporationIds: [98000100], allianceIds: [99000100] },
      alongside: {
        characterIds: [7002],
        corporationIds: [98000001, 1000125],
        allianceIds: [99000001],
      },
    });
    expect(row?.raw).toEqual({
      characterId: PILOT,
      at: '2026-11-25T10:00:00.000Z',
      what: 'kill',
      partyId: 7001,
      amount: 612_400_000,
      corporationId: 98000100,
      allianceId: 99000100,
      killmailId: 100,
      shipTypeId: 17738,
      systemId: 30000142,
      solo: false,
    });
  });

  it('marks a kill with no other player attacker as solo', () => {
    const [row] = parseZkillList(
      [
        killmail({
          attackers: [
            { character_id: PILOT, corporation_id: 98000002, ship_type_id: 17738 },
            { corporation_id: 1000125 },
          ],
        }),
      ],
      PILOT,
      'kill',
      NOW
    );
    expect(row?.kill.solo).toBe(true);
    expect(row?.kill.alongside.characterIds).toEqual([]);
  });

  it('reads a loss: the attackers oppose and the final blow leads', () => {
    const [row] = parseZkillList(
      [
        killmail({
          victim: { character_id: PILOT, corporation_id: 98000002, ship_type_id: 17738 },
          attackers: [
            { character_id: 7003, corporation_id: 98000100, alliance_id: 99000100 },
            { character_id: 7004, corporation_id: 98000001, final_blow: true },
          ],
        }),
      ],
      PILOT,
      'loss',
      NOW
    );
    expect(row?.kill.side).toBe('loss');
    expect(row?.kill.shipTypeId).toBe(17738);
    expect(row?.kill.partyId).toBe(7004);
    expect(row?.kill.opposing).toEqual({
      characterIds: [7003, 7004],
      corporationIds: [98000100, 98000001],
      allianceIds: [99000100],
    });
    expect(row?.kill.alongside).toEqual({ characterIds: [], corporationIds: [], allianceIds: [] });
    expect(row?.raw.corporationId).toBe(98000001);
  });

  it('drops killmails older than 12 months and ones it cannot read', () => {
    const rows = parseZkillList(
      [
        killmail({ killmail_id: 1, killmail_time: '2025-11-29T00:00:00Z' }),
        killmail({ killmail_id: 2, killmail_time: 'not a date' }),
        { killmail_id: 3 },
        'nonsense',
        killmail({ killmail_id: 4 }),
      ],
      PILOT,
      'kill',
      NOW
    );
    expect(rows.map((row) => row.kill.killmailId)).toEqual([4]);
  });

  it('keeps the newest per side up to the cap', () => {
    const many = Array.from({ length: VETTING_KILLS_PER_SIDE + 20 }, (_, index) =>
      killmail({ killmail_id: index + 1 })
    );
    expect(parseZkillList(many, PILOT, 'kill', NOW)).toHaveLength(VETTING_KILLS_PER_SIDE);
  });

  it('keeps the newest killmails when the list is not newest first', () => {
    const many = Array.from({ length: VETTING_KILLS_PER_SIDE + 1 }, (_, index) =>
      killmail({
        killmail_id: index + 1,
        killmail_time: new Date(NOW - (index + 1) * 60_000).toISOString(),
      })
    ).reverse();
    const kept = parseZkillList(many, PILOT, 'kill', NOW).map((row) => row.kill.killmailId);
    expect(kept).toHaveLength(VETTING_KILLS_PER_SIDE);
    expect(kept[0]).toBe(1);
    expect(kept).not.toContain(VETTING_KILLS_PER_SIDE + 1);
  });

  it('caps the corporations and alliances listed for one side', () => {
    const fleet = Array.from({ length: 200 }, (_, index) => ({
      character_id: 5000 + index,
      corporation_id: 98100000 + index,
      alliance_id: 99100000 + index,
    }));
    const [row] = parseZkillList(
      [killmail({ victim: { character_id: PILOT, corporation_id: 1 }, attackers: fleet })],
      PILOT,
      'loss',
      NOW
    );
    expect(row?.kill.opposing.characterIds).toHaveLength(20);
    expect(row?.kill.opposing.corporationIds).toHaveLength(60);
    expect(row?.kill.opposing.allianceIds).toHaveLength(60);
  });

  it('keeps a missing value as no value', () => {
    const [row] = parseZkillList([killmail({ zkb: {} })], PILOT, 'kill', NOW);
    expect(row?.kill.value).toBeNull();
    expect(row?.raw.amount).toBeUndefined();
  });
});

function reader(answer: (url: string) => Response | Promise<Response>) {
  const urls: string[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    urls.push(url);
    expect(new Headers(init?.headers).get('User-Agent')).toMatch(/Neocom Desk/);
    return answer(url);
  }) as unknown as typeof fetch;
  return { read: zkillVettingReader(fetchImpl, () => NOW).read, urls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('zkillVettingReader', () => {
  it('reads kills and losses and returns both as kill rows and raw rows', async () => {
    const { read, urls } = reader((url) =>
      json(
        url.includes('/kills/')
          ? [killmail()]
          : [
              killmail({
                killmail_id: 200,
                victim: { character_id: PILOT, corporation_id: 98000002, ship_type_id: 17738 },
              }),
            ]
      )
    );
    const got = await read(PILOT);
    expect(urls).toEqual([
      `https://zkillboard.com/api/kills/characterID/${PILOT}/`,
      `https://zkillboard.com/api/losses/characterID/${PILOT}/`,
    ]);
    expect(got?.kills.map((kill) => kill.killmailId)).toEqual([100, 200]);
    expect(got?.raw.map((row) => row.what)).toEqual(['kill', 'loss']);
  });

  it('reads a list whose killmails are all older than the window as empty, not failed', async () => {
    const { read } = reader(() => json([killmail({ killmail_time: '2020-01-01T00:00:00Z' })]));
    expect(await read(PILOT)).toEqual({ kills: [], raw: [] });
  });

  it('reports an empty history as read, not failed', async () => {
    const { read } = reader(() => json([]));
    expect(await read(PILOT)).toEqual({ kills: [], raw: [] });
  });

  it.each([
    ['a rate limit', () => json({}, 429)],
    ['a server error', () => json({}, 503)],
    ['a body that is not a list', () => json({ error: 'nope' })],
    ['a list where nothing is a killmail', () => json([{ killmail_id: 1, zkb: { hash: 'x' } }])],
    [
      'a request that throws',
      () => {
        throw new Error('network');
      },
    ],
  ])('returns null on %s, so the source is missing and never "clear"', async (_name, answer) => {
    const { read } = reader(answer);
    expect(await read(PILOT)).toBeNull();
  });

  it('gives up after the timeout', () => {
    expect(VETTING_ZKILL_TIMEOUT_MS).toBeLessThanOrEqual(20_000);
  });
});
