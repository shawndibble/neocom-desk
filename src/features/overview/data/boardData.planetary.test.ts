import { describe, expect, it, vi } from 'vitest';
import type { PlanetPin } from '@/esi/endpoints';
import { piFixture } from '@/sde/__fixtures__/pi';

const reads = vi.hoisted(() => ({
  pins: [] as PlanetPin[],
  detail: true,
  pi: null as unknown,
}));

vi.mock('@/features/pi/data', () => ({
  loadCharacterPlanets: async () => ({
    cached: {
      data: [{ planet_id: 40, solar_system_id: 1, planet_type: 'temperate', upgrade_level: 4 }],
      fetchedAt: new Date(0),
    },
    needsReauth: false,
  }),
  loadAllColonyDetails: async () =>
    new Map([[40, { cached: reads.detail ? { data: { pins: reads.pins, links: [] } } : null }]]),
}));
vi.mock('@/features/pi/names', () => ({ loadPlanetName: async () => 'Efa IV' }));
vi.mock('@/sde/loadSde', () => ({
  loadPi: async () => {
    if (reads.pi === null) throw new Error('no pi.json');
    return reads.pi;
  },
}));

const { loadPlanetaryBoard } = await import('./boardData');

const launchpad: PlanetPin = {
  pin_id: 1,
  type_id: 2256,
  latitude: 0,
  longitude: 0,
  contents: [{ type_id: 2268, amount: 450_000 }],
};
const PI = piFixture({
  raw: [{ typeID: 2268, name: 'Aqueous Liquids', volume: 0.01, planetTypes: ['temperate'] }],
});

async function colony() {
  const board = await loadPlanetaryBoard(1, { cancelled: false });
  return board.batches.flatMap((batch) => batch.colonies)[0];
}

describe('loadPlanetaryBoard storage', () => {
  it("carries each colony's storage fill from its pins", async () => {
    Object.assign(reads, { pins: [launchpad], detail: true, pi: PI });
    expect((await colony())?.storage).toEqual({ usedM3: 4_500, capacityM3: 10_000 });
  });

  it('leaves storage off when the planetary data cannot be read', async () => {
    Object.assign(reads, { pins: [launchpad], detail: true, pi: null });
    expect((await colony())?.storage).toBeUndefined();
  });

  it('leaves storage off when the colony layout was not read', async () => {
    Object.assign(reads, { pins: [], detail: false, pi: PI });
    expect((await colony())?.storage).toBeUndefined();
  });
});
