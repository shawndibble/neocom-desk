import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StarMapModel } from '@/engine/starMap/model';
import { MINUTE_MS } from '@/lib/age';

const loadRegionRecentKills = vi.fn();
const loadStargate = vi.fn();
vi.mock('../../routeKillsData', () => ({
  RECENT_KILLS_TTL_MS: 300_000,
  loadRegionRecentKills: (id: number) => loadRegionRecentKills(id),
  loadStargate: (id: number) => loadStargate(id),
}));

const { loadGateKills } = await import('./useGateKills');

const NOW = Date.parse('2026-12-01T12:00:00Z');
const GATE_ID = 50007793;
const AT = { x: -1017580707840, y: -65788600320, z: -1400259010560 };
const system = (id: number, regionId: number, name: string) => ({
  id,
  name,
  regionId,
  x: 0,
  y: 0,
  security: 0.5,
  constellationId: 1,
});
const model = {
  byId: new Map([
    [30002062, system(30002062, 10000042, 'Todifrauan')],
    [30002064, system(30002064, 10000042, 'Arnstur')],
    [30000142, system(30000142, 10000002, 'Jita')],
  ]),
} as unknown as StarMapModel;
const kill = (minutesAgo: number, locationId: number | null) => ({
  killmailId: minutesAgo,
  time: NOW - minutesAgo * MINUTE_MS,
  locationId,
  attackers: [],
  position: { ...AT, x: AT.x + 5_000 },
});

beforeEach(() => {
  loadRegionRecentKills.mockReset();
  loadStargate.mockReset();
});

describe('loadGateKills', () => {
  it("places a system's recent kills at the ESI stargate named by zKillboard's location", async () => {
    loadRegionRecentKills.mockResolvedValue({
      ok: true,
      bySystem: new Map([[30002062, [kill(2, GATE_ID), kill(45, 50000001)]]]),
    });
    loadStargate.mockResolvedValue({
      name: 'Stargate (Arnstur)',
      system_id: 30002062,
      destination: { system_id: 30002064, stargate_id: 1 },
      position: AT,
    });
    const out = await loadGateKills([30002062], model, NOW);
    expect(out.get(30002062)).toEqual([
      { destinationId: 30002064, destinationName: 'Arnstur', kills: 1, newestAgeMs: 120_000 },
    ]);
    expect(loadStargate).toHaveBeenCalledTimes(1);
  });

  it('marks a system unknown, never zero, when its region or a stargate cannot be read', async () => {
    loadRegionRecentKills.mockImplementation(async (regionId: number) =>
      regionId === 10000002
        ? { ok: false, reason: 'offline' }
        : { ok: true, bySystem: new Map([[30002062, [kill(1, GATE_ID)]]]) }
    );
    loadStargate.mockResolvedValue(null);
    const out = await loadGateKills([30002062, 30000142, 30002064], model, NOW);
    expect(out.get(30002062)).toBeNull();
    expect(out.get(30000142)).toBeNull();
    expect(out.get(30002064)).toEqual([]);
  });
});
