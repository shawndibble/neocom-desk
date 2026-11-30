import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';

const fetchPilotKillmailHistory = vi.fn();
vi.mock('@/lib/zkillboard', () => ({
  fetchPilotKillmailHistory: (...a: unknown[]) => fetchPilotKillmailHistory(...a),
}));
vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: async () => new Map<number, string>(),
}));
vi.mock('@/sde/solarSystems', () => ({
  loadSolarSystemsById: async () => new Map([[30000142, { name: 'Jita' }]]),
}));

import { loadKillsWidget } from './kindLoaders';

const CHARACTER_ID = 91;

const killmail = (killmailId: number, side: 'kill' | 'loss', victimShip: number) => ({
  killmailId,
  side,
  value: 1_000_000,
  detail: {
    time: '2026-11-20T12:00:00Z',
    systemId: 30000142,
    victim: { ship_type_id: victimShip },
  },
});

beforeEach(async () => {
  vi.clearAllMocks();
  await db.tokens.clear();
  await db.tokens.put({
    characterId: CHARACTER_ID,
    accessToken: 'a',
    refreshToken: 'r',
    expiresAt: Date.now() + 600_000,
    scopes: [],
  });
});

describe('loadKillsWidget', () => {
  it('takes the ship flown from the victim on a loss and from the pilot’s own attacker row on a kill', async () => {
    fetchPilotKillmailHistory.mockResolvedValue({
      ok: true,
      reachesBackTo: null,
      entries: [killmail(1, 'kill', 626), killmail(2, 'loss', 587), killmail(3, 'kill', 626)],
      flownShips: new Map([[1, 11]]),
    });
    const data = await loadKillsWidget();
    const flown = Object.fromEntries(data.entries.map((e) => [e.killmailId, e.flownTypeId]));
    expect(flown).toEqual({ 1: 11, 2: 587, 3: null });
    expect(data.entries.find((e) => e.killmailId === 1)?.shipTypeId).toBe(626);
  });
});
