import { afterEach, describe, expect, it } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { db } from '@/db';
import { seedCharacter } from '@/test/seed';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useHasNoColonies } from './useHasNoColonies';

const PILOT = 91;
const ALT = 92;

const cachePlanets = (characterId: number, value: unknown[]) =>
  db.esiCache.put({ characterId, key: 'planets', value, fetchedAt: Date.now() });

async function setup() {
  await seedCharacter(PILOT);
  await seedCharacter(ALT);
  useActiveCharacter.setState({ activeCharacterId: PILOT, hydrated: true });
  return renderHook(() => useHasNoColonies());
}

afterEach(async () => {
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: false });
  await db.characters.clear();
  await db.esiCache.clear();
});

describe('useHasNoColonies', () => {
  it('is true once an empty list is known, and false again when a colony appears', async () => {
    const { result } = await setup();
    expect(result.current).toBe(false);
    await cachePlanets(PILOT, []);
    await waitFor(() => expect(result.current).toBe(true));
    await cachePlanets(PILOT, [{ planet_id: 1 }]);
    await waitFor(() => expect(result.current).toBe(false));
  });

  it('is false while another character has colonies', async () => {
    const { result } = await setup();
    await cachePlanets(PILOT, []);
    await waitFor(() => expect(result.current).toBe(true));
    await cachePlanets(ALT, [{ planet_id: 2 }]);
    await waitFor(() => expect(result.current).toBe(false));
  });
});
