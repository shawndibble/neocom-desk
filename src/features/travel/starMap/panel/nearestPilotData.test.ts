import { afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { INFOMORPH_SYNCHRONIZING_SKILL_ID } from '@/engine/clone/cloneJump';
import { KEY as CLONES_KEY } from '@/features/character/clones';
import { LOCATION_KEY } from '@/features/character/location';
import { KEYS as SKILL_KEYS } from '@/features/skills/data';
import { HOUR_MS } from '@/lib/age';
import { GLOBAL_CACHE_CHARACTER_ID, STRUCTURE_CACHE_KEY_PREFIX, writeCached } from '@/esi/cache';
import type { CharacterClones, CharacterSkills } from '@/esi/endpoints';
import type { JumpBasis } from '@/features/route/jumpBasis';
import { loadNearestPilot } from './nearestPilotData';

const jumps = vi.hoisted(() => new Map<number, number>());
const fetches = vi.hoisted(() => vi.fn());
vi.mock('@/features/route/jumpBasis', () => ({
  jumpsBetween: async (origin: number) => {
    const n = jumps.get(origin);
    return n === undefined ? { kind: 'unknown', reason: 'noRoute' } : { kind: 'known', jumps: n };
  },
}));
vi.mock('@/sde/npcStations', () => ({
  lookupNpcStation: async (id: number) => (id === 60011866 ? { systemId: 30002659 } : null),
}));
vi.mock('@/sde/solarSystems', () => ({
  lookupSolarSystem: async (id: number) => (id === 30002659 ? { name: 'Dodixie' } : null),
}));
vi.mock('@/esi/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  esiFetch: fetches,
}));

const NOW = Date.parse('2026-12-03T12:00:00Z');
const TARGET = 30000142;
const BASIS = { rules: {}, network: {} } as unknown as Pick<JumpBasis, 'rules' | 'network'>;
const STRUCTURE = 1_035_000_000_001;

async function seed(characterId: number, systemId: number | null, clones?: CharacterClones) {
  await writeCached(characterId, LOCATION_KEY, systemId, NOW);
  if (clones) await writeCached(characterId, CLONES_KEY, clones, NOW);
  await writeCached<CharacterSkills>(
    characterId,
    SKILL_KEYS.skills,
    {
      skills: [
        {
          skill_id: INFOMORPH_SYNCHRONIZING_SKILL_ID,
          active_skill_level: 4,
          trained_skill_level: 4,
          skillpoints_in_skill: 0,
        },
      ],
      total_sp: 0,
    },
    NOW
  );
}

afterEach(async () => {
  jumps.clear();
  await db.esiCache.clear();
  await db.esiCacheMeta.clear();
});

describe('loadNearestPilot', () => {
  it('names the Character fewest jumps away from their cached location', async () => {
    await seed(1, 30002187);
    await seed(2, 30002510);
    jumps.set(30002187, 9).set(30002510, 4);
    expect(await loadNearestPilot(TARGET, [1, 2], BASIS, NOW)).toEqual({
      kind: 'character',
      characterId: 2,
      systemId: 30002510,
      jumps: 4,
      systemName: null,
    });
  });

  it('counts a cached jump clone, with its system and when the clone jump is ready', async () => {
    await seed(1, 30002187, {
      jump_clones: [
        { jump_clone_id: 1, location_id: 60011866, location_type: 'station', implants: [] },
      ],
      last_clone_jump_date: new Date(NOW - 14 * HOUR_MS).toISOString(),
    });
    jumps.set(30002187, 9).set(30002659, 2);
    expect(await loadNearestPilot(TARGET, [1], BASIS, NOW)).toEqual({
      kind: 'clone',
      characterId: 1,
      systemId: 30002659,
      readyAt: NOW + 6 * HOUR_MS,
      jumps: 2,
      systemName: 'Dodixie',
    });
  });

  it('resolves a structure clone through the structure cache and skips one it cannot place', async () => {
    const clones: CharacterClones = {
      jump_clones: [
        { jump_clone_id: 1, location_id: STRUCTURE, location_type: 'structure', implants: [] },
        { jump_clone_id: 2, location_id: STRUCTURE + 1, location_type: 'structure', implants: [] },
      ],
    };
    await seed(1, null, clones);
    await writeCached(
      GLOBAL_CACHE_CHARACTER_ID,
      `${STRUCTURE_CACHE_KEY_PREFIX}${STRUCTURE}`,
      { name: 'Keepstar', solar_system_id: 30002187, owner_id: 1 },
      NOW
    );
    jumps.set(30002187, 7);
    expect(await loadNearestPilot(TARGET, [1], BASIS, NOW)).toMatchObject({
      kind: 'clone',
      systemId: 30002187,
      jumps: 7,
    });
  });

  it('returns nothing when no location or clone is cached, and never fetches', async () => {
    expect(await loadNearestPilot(TARGET, [1, 2], BASIS, NOW)).toBeNull();
    expect(fetches).not.toHaveBeenCalled();
  });
});
