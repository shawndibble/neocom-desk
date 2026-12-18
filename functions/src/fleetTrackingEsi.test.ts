import { describe, expect, it, vi } from 'vitest';
import { esiFleetReader } from './fleetTrackingEsi.js';

const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

const route = (table: Record<string, Response>) =>
  vi.fn(async (url: string | URL | Request) => {
    const key = Object.keys(table).find((k) => String(url).includes(k));
    return key ? table[key]!.clone() : json(500);
  }) as unknown as typeof fetch;

const FLEET = { fleet_id: 55, fleet_boss_id: 7, role: 'fleet_commander' };
const MEMBER = {
  character_id: 7,
  ship_type_id: 1,
  solar_system_id: 2,
  join_time: '2026-12-13T12:00:00Z',
};

describe('esiFleetReader', () => {
  it('reads the fleet and its members with the Character token', async () => {
    const fetchImpl = route({
      '/characters/7/fleet/': json(200, FLEET),
      '/fleets/55/members/': json(200, [MEMBER]),
    });
    const outcome = await esiFleetReader(fetchImpl)(7, 'tok', null);
    expect(outcome).toEqual({
      kind: 'members',
      fleetId: 55,
      members: [
        { characterId: 7, shipTypeId: 1, systemId: 2, joinedAt: Date.parse(MEMBER.join_time) },
      ],
    });
    const headers = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0]![1].headers;
    expect(headers.Authorization).toBe('Bearer tok');
    expect(headers['X-Compatibility-Date']).toBeTruthy();
  });

  it('says not-boss when another Character leads the fleet', async () => {
    const fetchImpl = route({ '/characters/7/fleet/': json(200, { ...FLEET, fleet_boss_id: 9 }) });
    expect(await esiFleetReader(fetchImpl)(7, 'tok', null)).toEqual({ kind: 'not-boss' });
  });

  it('says fleet-gone when the Character is in no fleet or in a different one than the op tracked', async () => {
    const none = route({ '/characters/7/fleet/': json(404) });
    expect(await esiFleetReader(none)(7, 'tok', null)).toEqual({ kind: 'fleet-gone' });
    const other = route({ '/characters/7/fleet/': json(200, FLEET) });
    expect(await esiFleetReader(other)(7, 'tok', 54)).toEqual({ kind: 'fleet-gone' });
    const members404 = route({
      '/characters/7/fleet/': json(200, FLEET),
      '/fleets/55/members/': json(404),
    });
    expect(await esiFleetReader(members404)(7, 'tok', 55)).toEqual({ kind: 'fleet-gone' });
  });

  it('says no-access on a refusal, and unreachable on backoff, errors or a malformed body', async () => {
    expect(
      await esiFleetReader(route({ '/characters/7/fleet/': json(403) }))(7, 'tok', null)
    ).toEqual({ kind: 'no-access' });
    for (const res of [json(429), json(500), json(200, { nope: true })]) {
      expect(await esiFleetReader(route({ '/characters/7/fleet/': res }))(7, 'tok', null)).toEqual({
        kind: 'unreachable',
      });
    }
    const badMembers = route({
      '/characters/7/fleet/': json(200, FLEET),
      '/fleets/55/members/': json(200, { not: 'a list' }),
    });
    expect(await esiFleetReader(badMembers)(7, 'tok', null)).toEqual({ kind: 'unreachable' });
  });
});
