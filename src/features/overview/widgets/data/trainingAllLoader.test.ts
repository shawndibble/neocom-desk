import { describe, expect, it, vi } from 'vitest';
import { loadTrainingAll } from './loaders';

const queues: Record<number, { cached: unknown; needsReauth: boolean }> = {
  1: {
    cached: { data: [{ skill_id: 3300, queue_position: 0 }], fetchedAt: new Date(2000) },
    needsReauth: false,
  },
  2: { cached: { data: [], fetchedAt: new Date(1000) }, needsReauth: false },
  3: { cached: null, needsReauth: true },
  4: { cached: null, needsReauth: false },
};

vi.mock('@/features/character/allCharactersFanOut', () => ({
  fanOutAllCharacters: async ({
    load,
  }: {
    load: (c: { characterId: number; name: string }) => Promise<unknown>;
  }) => {
    const all = [1, 2, 3, 4].map((id) => ({ characterId: id, name: `C${id}` }));
    const loaded = await Promise.all(all.map(load));
    return {
      entries: loaded.filter((entry) => entry !== null),
      skipped: all.filter((_, i) => loaded[i] === null),
    };
  },
}));
vi.mock('@/features/skills/data', () => ({
  loadCharacterSkillQueueWithStatus: async (id: number) => queues[id],
}));
vi.mock('@/features/skills/skillMap', () => ({
  loadSkillCatalog: async () => ({ bySkillTypeID: new Map() }),
}));

describe('loadTrainingAll', () => {
  it('keeps an empty queue apart from an unknown one needing a login, and drops an unread one', async () => {
    const data = await loadTrainingAll();
    expect(data.characters.map((c) => [c.name, c.queue?.length ?? null, c.needsReauth])).toEqual([
      ['C1', 1, false],
      ['C2', 0, false],
      ['C3', null, true],
    ]);
    expect(data.skipped).toBe(1);
    expect(data.fetchedAt).toEqual(new Date(1000));
  });
});
