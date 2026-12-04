import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NpcCorporationsFile } from '@/sde/types';

const loadNpcCorporationsFile = vi.fn<() => Promise<NpcCorporationsFile>>();
vi.mock('@/sde/loadSde', () => ({
  loadNpcCorporationsFile: () => loadNpcCorporationsFile(),
}));

import { loadFactions } from './factions';

beforeEach(() => {
  loadNpcCorporationsFile.mockReset();
});

describe('loadFactions', () => {
  it('reads the factions from the baked NPC corporations file, in the shape ESI served', async () => {
    loadNpcCorporationsFile.mockResolvedValue({
      corporations: [],
      factions: [
        {
          id: 500001,
          name: 'Caldari State',
          description: 'Ruled by corporations.',
          corporationId: 1000035,
          militiaCorporationId: 1000180,
          solarSystemId: 30000145,
          sizeFactor: 5,
          isUnique: true,
          stationCount: 1601,
          stationSystemCount: 575,
        },
        {
          id: 500021,
          name: 'Unknown',
          description: '',
          sizeFactor: 0,
          isUnique: false,
          stationCount: 0,
          stationSystemCount: 0,
        },
      ],
    });
    expect(await loadFactions()).toEqual([
      {
        faction_id: 500001,
        name: 'Caldari State',
        description: 'Ruled by corporations.',
        corporation_id: 1000035,
        militia_corporation_id: 1000180,
        size_factor: 5,
        solar_system_id: 30000145,
        station_count: 1601,
        station_system_count: 575,
        is_unique: true,
      },
      {
        faction_id: 500021,
        name: 'Unknown',
        description: '',
        size_factor: 0,
        station_count: 0,
        station_system_count: 0,
        is_unique: false,
      },
    ]);
  });

  it('answers null when the baked file fails to load', async () => {
    loadNpcCorporationsFile.mockRejectedValue(new Error('offline'));
    expect(await loadFactions()).toBeNull();
  });
});
