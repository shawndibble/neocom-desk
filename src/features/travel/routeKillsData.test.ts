import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchSystemRecentKills = vi.fn();
const fetchRegionRecentKills = vi.fn();
vi.mock('@/lib/zkillboard', () => ({
  KILLS_HOUR_SECONDS: 3600,
  KILLS_DAY_SECONDS: 86400,
  fetchSystemRecentKills: (id: number, seconds: number) => fetchSystemRecentKills(id, seconds),
  fetchRegionRecentKills: (id: number, seconds: number) => fetchRegionRecentKills(id, seconds),
}));

const getUniverseStargate = vi.fn();
const lookupSolarSystem = vi.fn();
vi.mock('@/sde/universeRecords', () => ({
  getUniverseStargate: (id: number) => getUniverseStargate(id),
}));
vi.mock('@/sde/solarSystems', () => ({
  lookupSolarSystem: (id: number) => lookupSolarSystem(id),
}));

const lookupStargate = vi.fn();
vi.mock('@/sde/celestials', () => ({
  lookupStargate: (id: number) => lookupStargate(id),
}));

const lookupNpcStation = vi.fn();
vi.mock('@/sde/npcStations', () => ({
  lookupNpcStation: (id: number) => lookupNpcStation(id),
}));

vi.mock('@/sde/loadSde', () => ({
  loadTypes: async () => ({ '22456': { name: 'Sabre', groupID: 541, volume: 1 } }),
}));

const {
  RECENT_KILLS_TTL_MS,
  clearRouteKillCaches,
  loadRegionRecentKills,
  loadSystemRecentKills,
  loadTypeGroups,
  resolveKillLocations,
} = await import('./routeKillsData');
const { KILLS_DAY_SECONDS, KILLS_HOUR_SECONDS } = await import('@/lib/zkillboard');

beforeEach(() => {
  clearRouteKillCaches();
  fetchSystemRecentKills.mockReset();
  fetchRegionRecentKills.mockReset();
  getUniverseStargate.mockReset();
  lookupSolarSystem.mockReset();
  lookupStargate.mockReset();
  lookupStargate.mockResolvedValue(null);
  lookupNpcStation.mockReset();
});

describe('loadSystemRecentKills', () => {
  it('serves a system from cache for five minutes, then asks again', async () => {
    fetchSystemRecentKills.mockResolvedValue({ ok: true, kills: [] });
    await loadSystemRecentKills(1, 0);
    await loadSystemRecentKills(1, RECENT_KILLS_TTL_MS - 1);
    expect(fetchSystemRecentKills).toHaveBeenCalledTimes(1);
    await loadSystemRecentKills(1, RECENT_KILLS_TTL_MS);
    expect(fetchSystemRecentKills).toHaveBeenCalledTimes(2);
  });

  it('shares one request between two callers asking at once', async () => {
    fetchSystemRecentKills.mockResolvedValue({ ok: true, kills: [] });
    await Promise.all([loadSystemRecentKills(1, 0), loadSystemRecentKills(1, 0)]);
    expect(fetchSystemRecentKills).toHaveBeenCalledTimes(1);
  });

  it('caches the hour and the day of one system separately', async () => {
    fetchSystemRecentKills.mockResolvedValue({ ok: true, kills: [] });
    await loadSystemRecentKills(1, 0);
    await loadSystemRecentKills(1, 0, 86400);
    await loadSystemRecentKills(1, 1, 86400);
    expect(fetchSystemRecentKills.mock.calls).toEqual([
      [1, 3600],
      [1, 86400],
    ]);
  });

  it('does not cache a failure, so the next look retries', async () => {
    fetchSystemRecentKills.mockResolvedValueOnce({ ok: false });
    expect(await loadSystemRecentKills(1, 0)).toEqual({ ok: false });
    fetchSystemRecentKills.mockResolvedValueOnce({ ok: true, kills: [] });
    expect(await loadSystemRecentKills(1, 1)).toEqual({ ok: true, kills: [] });
  });
});

describe('resolveKillLocations', () => {
  it('names stargates from the SDE API once per session and stations from the snapshot', async () => {
    getUniverseStargate.mockResolvedValue({
      data: {
        stargate_id: 50014002,
        name: 'Stargate (Nourvukaiken)',
        system_id: 30002813,
        destination: { system_id: 30001376 },
      },
    });
    lookupNpcStation.mockResolvedValue({ id: 60012157, name: 'Tama VII', systemId: 30002813 });

    const first = await resolveKillLocations([50014002, 60012157, 40178880, 50014002]);
    expect(first).toEqual(
      new Map([
        [
          50014002,
          { kind: 'stargate', name: 'Stargate (Nourvukaiken)', destinationSystemId: 30001376 },
        ],
        [60012157, { kind: 'station', name: 'Tama VII' }],
      ])
    );
    await resolveKillLocations([50014002]);
    expect(getUniverseStargate).toHaveBeenCalledTimes(1);
  });

  it('names a baked stargate from the bake and the baked system name, without the SDE API', async () => {
    lookupStargate.mockResolvedValue({
      systemId: 30002813,
      destinationSystemId: 30001376,
      position: { x: 0, y: 0, z: 0 },
    });
    lookupSolarSystem.mockResolvedValue({ name: 'Nourvukaiken' });

    expect(await resolveKillLocations([50014002])).toEqual(
      new Map([
        [
          50014002,
          { kind: 'stargate', name: 'Stargate (Nourvukaiken)', destinationSystemId: 30001376 },
        ],
      ])
    );
    expect(lookupSolarSystem).toHaveBeenCalledWith(30001376);
    expect(getUniverseStargate).not.toHaveBeenCalled();
  });

  it('leaves a location out when it cannot be read, and retries it next time', async () => {
    getUniverseStargate.mockRejectedValueOnce(new Error('offline'));
    lookupNpcStation.mockResolvedValue(null);
    expect(await resolveKillLocations([50014002, 1_000_000_000_000])).toEqual(new Map());

    getUniverseStargate.mockResolvedValueOnce({
      data: {
        stargate_id: 50014002,
        name: 'Stargate (Nourvukaiken)',
        system_id: 30002813,
        destination: { system_id: 30001376 },
      },
    });
    expect((await resolveKillLocations([50014002])).size).toBe(1);
  });
});

describe('loadTypeGroups', () => {
  it('looks a type up to its group, and an unknown type to undefined', async () => {
    const groupOf = await loadTypeGroups();
    expect(groupOf(22456)).toBe(541);
    expect(groupOf(1)).toBeUndefined();
  });
});

describe('loadRegionRecentKills', () => {
  it('serves a region from cache for five minutes, then asks again', async () => {
    fetchRegionRecentKills.mockResolvedValue({ ok: true, bySystem: new Map() });
    await loadRegionRecentKills(10000002, 0);
    await loadRegionRecentKills(10000002, RECENT_KILLS_TTL_MS - 1);
    expect(fetchRegionRecentKills).toHaveBeenCalledTimes(1);
    await loadRegionRecentKills(10000002, RECENT_KILLS_TTL_MS);
    expect(fetchRegionRecentKills).toHaveBeenCalledTimes(2);
  });

  it('shares one request between two callers asking at once', async () => {
    fetchRegionRecentKills.mockResolvedValue({ ok: true, bySystem: new Map() });
    await Promise.all([loadRegionRecentKills(1, 0), loadRegionRecentKills(1, 0)]);
    expect(fetchRegionRecentKills).toHaveBeenCalledTimes(1);
  });

  it('keeps the last hour and the last 24 hours apart', async () => {
    fetchRegionRecentKills.mockResolvedValue({ ok: true, bySystem: new Map() });
    await loadRegionRecentKills(1, 0);
    await loadRegionRecentKills(1, 0, KILLS_DAY_SECONDS);
    expect(fetchRegionRecentKills.mock.calls).toEqual([
      [1, KILLS_HOUR_SECONDS],
      [1, KILLS_DAY_SECONDS],
    ]);
  });

  it('does not cache a failure, so the next look retries', async () => {
    fetchRegionRecentKills.mockResolvedValueOnce({ ok: false });
    expect(await loadRegionRecentKills(1, 0)).toEqual({ ok: false });
    fetchRegionRecentKills.mockResolvedValueOnce({ ok: true, bySystem: new Map() });
    expect(await loadRegionRecentKills(1, 1)).toEqual({ ok: true, bySystem: new Map() });
  });
});
