import { beforeEach, describe, expect, it } from 'vitest';
import { HttpsError } from 'firebase-functions/v2/https';
import { clearShipGroupCache, parseEsiKillmail, srpKillmailSource } from './srpKillmailEsi.js';
import { clearSdeRelease, SDE_API_BASE } from './sdeApi.js';

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('parseEsiKillmail', () => {
  it('reads victim, hull, system and time', () => {
    expect(
      parseEsiKillmail(5, {
        killmail_time: '2026-10-21T12:00:00Z',
        solar_system_id: 30000142,
        victim: { character_id: 1, corporation_id: 2, ship_type_id: 587 },
      })
    ).toMatchObject({
      killedAt: Date.parse('2026-10-21T12:00:00Z'),
      solarSystemId: 30000142,
      victim: { characterId: 1, corporationId: 2, shipTypeId: 587, items: [] },
    });
  });
  it('keeps each top-level item flag for the doctrine check', () => {
    const km = parseEsiKillmail(5, {
      killmail_time: '2026-10-21T12:00:00Z',
      solar_system_id: 1,
      victim: {
        ship_type_id: 587,
        items: [{ item_type_id: 405, flag: 27, quantity_destroyed: 1 }, { item_type_id: 34 }],
      },
    });
    expect(km.victim.items[0]).toMatchObject({ item_type_id: 405, flag: 27 });
    expect(km.victim.items[1]).not.toHaveProperty('flag');
  });
  it('refuses a killmail it cannot read', () => {
    expect(() => parseEsiKillmail(5, { victim: {} })).toThrow(HttpsError);
  });
});

describe('srpKillmailSource', () => {
  beforeEach(() => {
    clearShipGroupCache();
    clearSdeRelease();
  });

  it('zkill returns hash and value, and never throws', async () => {
    const hash = 'c'.repeat(40);
    const ok = srpKillmailSource(() => json([{ zkb: { hash, totalValue: 12.5e6 } }]));
    expect(await ok.zkill(1)).toEqual({ hash, totalValue: 12.5e6 });
    for (const fetchImpl of [
      () => json({}, 429),
      () => Promise.reject(new Error('down')),
      () => json('nope'),
    ]) {
      expect(await srpKillmailSource(fetchImpl as typeof fetch).zkill(1)).toEqual({
        hash: null,
        totalValue: null,
      });
    }
  });

  it('a fetch rejection is unavailable, a 404 is killmail-not-found', async () => {
    const boom = srpKillmailSource((() =>
      Promise.reject(new TypeError('network'))) as typeof fetch);
    await expect(boom.killmail(1, 'c'.repeat(40))).rejects.toMatchObject({ code: 'unavailable' });
    const gone = srpKillmailSource((() => json({}, 404)) as typeof fetch);
    await expect(gone.killmail(1, 'c'.repeat(40))).rejects.toMatchObject({
      code: 'not-found',
    });
  });

  const sde = (record: unknown, seen: string[] = []) =>
    ((url: string, init: RequestInit) => {
      seen.push(url);
      expect((init.headers as Record<string, string>)['User-Agent']).toContain('Neocom Desk');
      return url === `${SDE_API_BASE}/latest/`
        ? json({ release: '20261202T110648Z' })
        : json(record ?? { error: 'Not found' }, record ? 200 : 404);
    }) as unknown as typeof fetch;

  it('asks the SDE API for each hull group once, from the dated release, with the User-Agent', async () => {
    const seen: string[] = [];
    const source = srpKillmailSource(sde({ typeID: 587, groupID: 25 }, seen));
    expect(await source.shipGroupId(587)).toBe(25);
    expect(await source.shipGroupId(587)).toBe(25);
    expect(seen).toEqual([
      `${SDE_API_BASE}/latest/`,
      `${SDE_API_BASE}/20261202T110648Z/types/587.json`,
    ]);
  });

  it('an SDE outage is unavailable, not a missing hull', async () => {
    const down = srpKillmailSource(((url: string) =>
      url === `${SDE_API_BASE}/latest/` ? json({}, 503) : json({})) as unknown as typeof fetch);
    await expect(down.shipGroupId(587)).rejects.toMatchObject({
      code: 'unavailable',
      message: 'The SDE did not answer',
    });
  });

  it('a hull the SDE does not know is unavailable', async () => {
    await expect(srpKillmailSource(sde(null)).shipGroupId(1)).rejects.toMatchObject({
      code: 'unavailable',
    });
  });

  it('maps ESI 404 to killmail-not-found', async () => {
    const source = srpKillmailSource(() => json({}, 404));
    await expect(source.killmail(1, 'a'.repeat(40))).rejects.toMatchObject({
      details: { reason: 'killmail-not-found' },
    });
  });

  it('jitaValue sums sell-min x quantity, skipping unpriced types, null on failure', async () => {
    const priced = srpKillmailSource(() =>
      json({
        '34': { sell: { min: '5.0', orderCount: '10' } },
        '35': { sell: { min: '0', orderCount: '0' } },
      })
    );
    expect(
      await priced.jitaValue(
        new Map([
          [34, 4],
          [35, 9],
        ])
      )
    ).toBe(20);
    expect(await srpKillmailSource(() => json({}, 500)).jitaValue(new Map([[34, 1]]))).toBeNull();
  });
});
