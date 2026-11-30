import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import type { NetWorthSnapshotRow } from '@/engine/netWorth/snapshot';
import type { AssetLocationValue } from '@/engine/netWorth/assetLocations';
import { loadNetWorthWidget } from './kindLoaders';

const mocks = vi.hoisted(() => ({
  station: vi.fn(),
  structure: vi.fn(),
}));
vi.mock('@/app/characterIdsWithScopes', () => ({
  characterIdsWithScopes: vi.fn(async () => [1, 2]),
}));
vi.mock('@/features/character/stations', () => ({ loadStationName: mocks.station }));
vi.mock('@/features/character/structures', () => ({ loadStructureName: mocks.structure }));

const JITA = 60003760;
const KEEPSTAR = 1_035_466_617_946;

function located(
  characterId: number,
  day: string,
  locations: AssetLocationValue[],
  recordedAt = 0
) {
  return { id: `${characterId}:${day}`, characterId, day, recordedAt, locations };
}

function row(characterId: number, day: string, extra: Partial<NetWorthSnapshotRow> = {}) {
  return {
    id: `${characterId}:${day}`,
    characterId,
    day,
    wallet: 100,
    assetValue: 50,
    escrow: 0,
    sellStock: 0,
    hubId: 'jita',
    updatedAt: 0,
    ...extra,
  };
}

beforeEach(async () => {
  await Promise.all([db.netWorthSnapshots.clear(), db.netWorthAssetLocations.clear()]);
  mocks.station.mockReset().mockResolvedValue('Jita IV - Moon 4 - Caldari Navy Assembly Plant');
  mocks.structure.mockReset().mockRejectedValue(new Error('403'));
});

describe('loadNetWorthWidget asset locations', () => {
  it("carries the newest row's asset value by location, with names where they resolve", async () => {
    await db.netWorthSnapshots.bulkPut([row(1, '2026-11-27'), row(1, '2026-11-28')]);
    await db.netWorthAssetLocations.bulkPut([
      located(1, '2026-11-27', [{ id: KEEPSTAR, kind: 'structure', value: 9 }]),
      located(1, '2026-11-28', [
        { id: JITA, kind: 'station', value: 40 },
        { id: KEEPSTAR, kind: 'structure', value: 7 },
        { id: 30000142, kind: 'space', value: 3 },
      ]),
    ]);
    const { characters } = await loadNetWorthWidget();
    expect(characters[0]!.locations).toEqual([
      {
        id: JITA,
        kind: 'station',
        value: 40,
        name: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant',
      },
      { id: KEEPSTAR, kind: 'structure', value: 7, name: null },
      { id: 30000142, kind: 'space', value: 3, name: null },
    ]);
    expect(mocks.structure).toHaveBeenCalledWith(1, KEEPSTAR);
    expect(mocks.station).toHaveBeenCalledTimes(1);
  });

  it('leaves locations off a Character whose newest row has none on this device, and reads no names', async () => {
    await db.netWorthSnapshots.bulkPut([row(2, '2026-11-27'), row(2, '2026-11-28')]);
    await db.netWorthAssetLocations.put(
      located(2, '2026-11-27', [{ id: JITA, kind: 'station', value: 50 }])
    );
    const { characters } = await loadNetWorthWidget();
    expect(characters[0]).not.toHaveProperty('locations');
    expect(mocks.station).not.toHaveBeenCalled();
  });

  it('marks a split recorded at another time than the snapshot row with its own time', async () => {
    await db.netWorthSnapshots.put(row(1, '2026-11-28', { updatedAt: 1_000 }));
    await db.netWorthAssetLocations.put(
      located(1, '2026-11-28', [{ id: JITA, kind: 'station', value: 50 }], 9_000)
    );
    const { characters } = await loadNetWorthWidget();
    expect(characters[0]!.locationsAt).toBe(9_000);
  });

  it('reads an unsplit marker as no split', async () => {
    await db.netWorthSnapshots.put(row(1, '2026-11-28'));
    await db.netWorthAssetLocations.put({
      ...located(1, '2026-11-28', []),
      unsplit: 'unlocated',
    });
    const { characters } = await loadNetWorthWidget();
    expect(characters[0]).not.toHaveProperty('locations');
  });
});
