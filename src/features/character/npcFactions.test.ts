import { describe, it, expect, beforeEach, vi } from 'vitest';
import { http } from 'msw';
import { mswServer, sdeRecords } from '@/test/msw';
import { SDE_API_BASE } from '@/sde/sdeApi';
import { db } from '@/db';
import { loadNpcFactions } from './npcFactions';

const baked = vi.hoisted(() => ({
  types: {} as Record<string, { groupID: number }>,
  groups: {} as Record<string, string>,
}));

vi.mock('@/sde/loadSde', () => ({
  loadTypes: async () => baked.types,
  loadGroupNamesFile: async () => baked.groups,
}));

const server = mswServer();

beforeEach(async () => {
  await db.esiCache.clear();
  baked.types = {};
  baked.groups = {};
});

function type(typeId: number, groupId: number) {
  return {
    [`types/${typeId}`]: { typeID: typeId, name: { en: `NPC ${typeId}` }, groupID: groupId },
  };
}

function group(groupId: number, name: string) {
  return { [`groups/${groupId}`]: { name: { en: name }, categoryID: 11, published: false } };
}

function countSdeCalls(table: string, counter: { calls: number }) {
  return http.get(`${SDE_API_BASE}/:release/${table}/:file`, () => {
    counter.calls += 1;
    return undefined;
  });
}

describe('loadNpcFactions', () => {
  it("maps each NPC type to its Group's pirate faction, or null when the Group names none", async () => {
    server.use(
      ...sdeRecords({
        ...type(16938, 603),
        ...type(17039, 631),
        ...type(17594, 383),
        ...group(603, 'Deadspace Blood Raiders Battleship'),
        ...group(631, 'Deadspace Serpentis Cruiser'),
        ...group(383, 'Destructible Sentry Gun'),
      })
    );
    const factions = await loadNpcFactions([16938, 17039, 17594]);
    expect(factions.get(16938)).toBe('Blood Raiders');
    expect(factions.get(17039)).toBe('Serpentis');
    expect(factions.get(17594)).toBeNull();
  });

  it('answers from the baked types and group names without any network call', async () => {
    baked.types = { '16938': { groupID: 603 } };
    baked.groups = { '603': 'Deadspace Blood Raiders Battleship' };
    const calls = { calls: 0 };
    server.use(countSdeCalls('types', calls), countSdeCalls('groups', calls));
    expect((await loadNpcFactions([16938])).get(16938)).toBe('Blood Raiders');
    expect(calls.calls).toBe(0);
  });

  it('serves a repeat lookup from the cache without touching the network', async () => {
    server.use(
      ...sdeRecords({ ...type(16938, 603), ...group(603, 'Deadspace Blood Raiders Battleship') })
    );
    await loadNpcFactions([16938]);
    server.resetHandlers();
    expect((await loadNpcFactions([16938])).get(16938)).toBe('Blood Raiders');
  });

  it('asks the SDE once per type and Group that concurrent callers both want', async () => {
    const types = { calls: 0 };
    const groups = { calls: 0 };
    server.use(
      countSdeCalls('types', types),
      countSdeCalls('groups', groups),
      ...sdeRecords({ ...type(24001, 613), ...group(613, 'Deadspace Guristas Cruiser') })
    );
    const [a, b] = await Promise.all([loadNpcFactions([24001]), loadNpcFactions([24001])]);
    expect(a.get(24001)).toBe('Guristas');
    expect(b.get(24001)).toBe('Guristas');
    expect(types.calls).toBe(1);
    expect(groups.calls).toBe(1);
  });

  it('leaves a type the SDE cannot resolve as null rather than failing the rest', async () => {
    server.use(
      ...sdeRecords({ ...type(16938, 603), ...group(603, 'Deadspace Blood Raiders Battleship') })
    );
    const factions = await loadNpcFactions([99999, 16938]);
    expect(factions.get(99999)).toBeNull();
    expect(factions.get(16938)).toBe('Blood Raiders');
  });
});
