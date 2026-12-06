import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { corpCacheKey } from '@/esi/cache';
import { seedCharacter } from '@/test/seed';
import { loadDockPlaces } from './routeDocks';

vi.mock('@/sde/loadMarketSde', () => ({
  loadNpcStations: async () => [{ id: 60003760, name: 'Jita IV - Moon 4', systemId: 30000142 }],
}));

const CORP = 98000001;
const FORTIZAR = 35833;
const fetchedAt = Date.now();

beforeEach(async () => {
  await db.esiCache.clear();
  await db.characters.clear();
});

describe('loadDockPlaces', () => {
  it('joins NPC stations, the corporation structures each corporation lists once, and structures seen by name', async () => {
    await seedCharacter(1, 'Pilot 1', { corporationId: CORP });
    await seedCharacter(2, 'Pilot 2', { corporationId: CORP });
    await seedCharacter(3, 'Pilot 3');
    const corpList = [
      {
        structure_id: 1000000000001,
        name: 'Home Fortizar',
        system_id: 30002187,
        type_id: FORTIZAR,
      },
    ];
    await db.esiCache.bulkPut([
      { characterId: 1, key: corpCacheKey(CORP, 'structures'), value: corpList, fetchedAt },
      { characterId: 2, key: corpCacheKey(CORP, 'structures'), value: corpList, fetchedAt },
      {
        characterId: 0,
        key: 'structure:1000000000002',
        value: { name: 'Seen Keepstar', solar_system_id: 30000144, type_id: 35834 },
        fetchedAt,
      },
    ]);

    const { places } = await loadDockPlaces();

    expect(places).toEqual([
      { kind: 'station', id: 60003760, name: 'Jita IV - Moon 4', systemId: 30000142 },
      {
        kind: 'structure',
        id: 1000000000001,
        name: 'Home Fortizar',
        systemId: 30002187,
        typeId: FORTIZAR,
        source: 'corp',
      },
      {
        kind: 'structure',
        id: 1000000000002,
        name: 'Seen Keepstar',
        systemId: 30000144,
        typeId: 35834,
        source: 'seen',
      },
    ]);
  });

  it('skips a corporation cache that holds no list, and gives each read its own stamp', async () => {
    await seedCharacter(1, 'Pilot 1', { corporationId: CORP });
    await db.esiCache.put({
      characterId: 1,
      key: corpCacheKey(CORP, 'structures'),
      value: { error: 'forbidden' },
      fetchedAt,
    });
    const first = await loadDockPlaces();
    const second = await loadDockPlaces();
    expect(first.places.map((p) => p.kind)).toEqual(['station']);
    expect(second.stamp).not.toBe(first.stamp);
  });

  it('shares one read between callers asking at once', async () => {
    const [a, b] = await Promise.all([loadDockPlaces(), loadDockPlaces()]);
    expect(a).toBe(b);
  });
});
