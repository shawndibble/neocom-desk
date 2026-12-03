import { describe, it, expect, beforeEach, vi } from 'vitest';
import { http } from 'msw';
import { mswServer, sdeRecords } from '@/test/msw';
import { SDE_API_BASE } from '@/sde/sdeApi';
import { db } from '@/db';
import { loadGroupNames } from './groupNames';

const baked = vi.hoisted(() => ({ names: {} as Record<string, string> }));

vi.mock('@/sde/loadSde', () => ({ loadGroupNamesFile: async () => baked.names }));

const server = mswServer();

beforeEach(async () => {
  await db.esiCache.clear();
  baked.names = {};
});

function group(groupId: number, name: string) {
  return {
    [`groups/${groupId}`]: { name: { en: name }, categoryID: 7, published: true },
  };
}

describe('loadGroupNames', () => {
  it('resolves each requested group id to its name', async () => {
    server.use(...sdeRecords({ ...group(483, 'Mining Laser'), ...group(25, 'Frigate') }));
    const names = await loadGroupNames([483, 25]);
    expect(names.get(483)).toBe('Mining Laser');
    expect(names.get(25)).toBe('Frigate');
  });

  it('asks the SDE once per distinct id, however many rows referenced it', async () => {
    let calls = 0;
    server.use(
      http.get(`${SDE_API_BASE}/:release/groups/483.json`, () => {
        calls += 1;
        return undefined;
      }),
      ...sdeRecords(group(483, 'Mining Laser'))
    );
    await loadGroupNames([483, 483, 483]);
    expect(calls).toBe(1);
  });

  it('serves a second call from the cache without touching the network', async () => {
    server.use(...sdeRecords(group(483, 'Mining Laser')));
    await loadGroupNames([483]);
    server.resetHandlers();
    expect((await loadGroupNames([483])).get(483)).toBe('Mining Laser');
  });

  it('omits an id the SDE cannot resolve, rather than inventing a label', async () => {
    server.use(...sdeRecords({}));
    expect((await loadGroupNames([99999])).has(99999)).toBe(false);
  });

  it('resolves what it can when one id in the batch fails', async () => {
    server.use(...sdeRecords(group(483, 'Mining Laser')));
    const names = await loadGroupNames([483, 99999]);
    expect(names.get(483)).toBe('Mining Laser');
    expect(names.has(99999)).toBe(false);
  });

  it('answers a baked group without any network call or cache write', async () => {
    baked.names = { '25': 'Frigate' };
    const calls = { n: 0 };
    server.use(
      http.get(`${SDE_API_BASE}/:release/groups/:file`, () => {
        calls.n += 1;
        return undefined;
      })
    );
    expect((await loadGroupNames([25])).get(25)).toBe('Frigate');
    expect(calls.n).toBe(0);
    expect(await db.esiCache.get([0, 'group:25'])).toBeUndefined();
  });

  it('makes no request at all for an empty list', async () => {
    expect((await loadGroupNames([])).size).toBe(0);
  });
});

describe('loadGroupNames — cache I/O', () => {
  it('reads every id in one bulk read and writes every resolved name in one bulk write', async () => {
    await db.esiCache.put({ characterId: 0, key: 'group:25', value: 'Frigate', fetchedAt: 1 });
    server.use(...sdeRecords({ ...group(483, 'Mining Laser'), ...group(18, 'Mineral') }));
    const get = vi.spyOn(db.esiCache, 'get');
    const put = vi.spyOn(db.esiCache, 'put');
    const bulkPut = vi.spyOn(db.esiCache, 'bulkPut');

    const names = await loadGroupNames([483, 25, 18]);

    expect(names.get(25)).toBe('Frigate');
    expect(names.get(18)).toBe('Mineral');
    expect(get).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
    expect(bulkPut).toHaveBeenCalledTimes(1);
    expect((await db.esiCache.get([0, 'group:483']))?.value).toBe('Mining Laser');
    get.mockRestore();
    put.mockRestore();
    bulkPut.mockRestore();
  });
});

describe('loadGroupNames — an unwritable cache', () => {
  it('still returns the names it resolved when the bulk write fails', async () => {
    server.use(...sdeRecords(group(483, 'Mining Laser')));
    const bulkPut = vi.spyOn(db.esiCache, 'bulkPut').mockRejectedValue(new Error('QuotaExceeded'));

    const names = await loadGroupNames([483]);

    expect(names.get(483)).toBe('Mining Laser');
    bulkPut.mockRestore();
  });
});
