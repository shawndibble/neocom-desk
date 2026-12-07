import { useCallback } from 'react';
import { fuelStacks, type FuelStack } from '@/engine/route/fuelStacks';
import { loadAllCharactersAssets } from '@/features/assets/assets';
import { resolvePlace } from '@/features/places';
import { useKeyedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';

export interface FuelHolding {
  key: string;
  locationType: 'station' | 'solar_system' | 'other';
  locationId: number;
  name: string | null;
  quantity: number;
  ship: { typeId: number; bay: 'fuel' | 'cargo'; characterName: string } | null;
}

export interface FuelOnHand {
  total: number;
  holdings: FuelHolding[];
}

interface CharacterStack extends FuelStack {
  characterId: number;
  characterName: string;
}

async function loadFuelOnHand(fuelTypeId: number, systemId: number): Promise<FuelOnHand | null> {
  const { entries } = await loadAllCharactersAssets();
  if (entries.length === 0) return null;
  const stacks: CharacterStack[] = entries.flatMap((entry) =>
    fuelStacks(entry.assets, fuelTypeId).map((stack) => ({
      ...stack,
      characterId: entry.characterId,
      characterName: entry.name,
    }))
  );
  const places = new Map<string, Promise<{ name: string | null; systemId: number | null }>>();
  const placeOf = (stack: CharacterStack) => {
    const key = `${stack.characterId}:${stack.rootId}`;
    let place = places.get(key);
    if (!place) {
      place = resolvePlace(
        {
          locationId: stack.rootId,
          characterId: stack.characterId,
          ...(stack.rootType === 'solar_system' ? { kind: 'solar_system' as const } : {}),
        },
        undefined,
        { settle: true }
      );
      places.set(key, place);
    }
    return place;
  };
  const holdings = new Map<string, FuelHolding>();
  for (const stack of stacks) {
    const place = await placeOf(stack);
    if (place.systemId !== systemId) continue;
    const key = stack.ship
      ? `${stack.rootId}:${stack.characterId}:${stack.ship.typeId}:${stack.ship.bay}`
      : `${stack.rootId}`;
    const held = holdings.get(key);
    if (held) {
      held.quantity += stack.quantity;
      continue;
    }
    holdings.set(key, {
      key,
      locationType: stack.rootType === 'item' ? 'other' : stack.rootType,
      locationId: stack.rootId,
      name: place.name,
      quantity: stack.quantity,
      ship: stack.ship ? { ...stack.ship, characterName: stack.characterName } : null,
    });
  }
  const sorted = [...holdings.values()].sort((a, b) => b.quantity - a.quantity);
  return { total: sorted.reduce((sum, h) => sum + h.quantity, 0), holdings: sorted };
}

export function useFuelOnHand(
  fuelTypeId: number | null,
  systemId: number | null
): AsyncLoad<FuelOnHand | null> {
  const load = useCallback(
    () => loadFuelOnHand(fuelTypeId as number, systemId as number),
    [fuelTypeId, systemId]
  );
  return useKeyedLoad(
    fuelTypeId === null || systemId === null ? null : `fuelOnHand:${fuelTypeId}:${systemId}`,
    load
  );
}
