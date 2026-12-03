import { describe, it, expect, beforeEach } from 'vitest';
import { http } from 'msw';
import { mswServer, sdeRecords } from '@/test/msw';
import { SDE_API_BASE } from '@/sde/sdeApi';
import { db } from '@/db';
import { loadMoonNames } from './moonNames';

let requests: string[] = [];
const server = mswServer();

beforeEach(async () => {
  await db.esiCache.clear();
  requests = [];
  server.use(
    http.get(`${SDE_API_BASE}/:release/mapMoons/:file`, ({ params }) => {
      requests.push(String(params.file).replace(/\.json$/, ''));
      return undefined;
    }),
    ...sdeRecords({
      'mapSolarSystems/30001000': { name: { en: 'Efa' }, securityStatus: 0.5 },
      'mapMoons/1': { solarSystemID: 30001000, celestialIndex: 5, orbitIndex: 1 },
      'mapMoons/2': { solarSystemID: 30001000, celestialIndex: 5, orbitIndex: 2 },
      'mapMoons/3': { solarSystemID: 30001000, celestialIndex: 5, orbitIndex: 3 },
    })
  );
});

describe('loadMoonNames', () => {
  it('names each moon from the SDE', async () => {
    const names = await loadMoonNames([1, 2]);
    expect(names.get(1)).toBe('Efa V - Moon 1');
    expect(names.get(2)).toBe('Efa V - Moon 2');
  });

  it('asks once per moon, then reads the cache', async () => {
    await loadMoonNames([1, 1, 2]);
    await loadMoonNames([1, 2]);
    expect(requests.sort()).toEqual(['1', '2']);
  });

  it('leaves out a moon the SDE cannot name instead of failing the rest', async () => {
    const names = await loadMoonNames([3, 404]);
    expect([...names.keys()]).toEqual([3]);
  });
});
