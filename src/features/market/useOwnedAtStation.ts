import { useCallback, useMemo } from 'react';
import {
  ownedAnywhere,
  ownedAtPlace,
  ownedPlaces,
  type OwnedPlace,
} from '@/engine/market/appraisalOwned';
import { loadAllCharactersAssets } from '@/features/assets/assets';
import { loadStationName } from '@/features/character/stations';
import { loadStructureNameNoRoster } from '@/features/character/structures';
import { useAsyncLoad, useKeyedLoad } from '@/lib/useAsyncLoad';

export interface OwnedAtStation {
  owned: ReadonlyMap<number, number> | null;
  ownedWithShips: ReadonlyMap<number, number> | null;
  loading: boolean;
  failed: boolean;
  places: readonly OwnedPlace[];
  placeNames: ReadonlyMap<number, string>;
}

export type OwnedScope = number | 'all';

type AssetEntries = Awaited<ReturnType<typeof loadAllCharactersAssets>>['entries'];

const NO_ENTRIES: AssetEntries = [];
const NO_PLACES: readonly OwnedPlace[] = [];
const NO_NAMES: ReadonlyMap<number, string> = new Map();

async function loadEntries(): Promise<AssetEntries> {
  return (await loadAllCharactersAssets()).entries;
}

async function loadPlaceNames(entries: AssetEntries): Promise<ReadonlyMap<number, string>> {
  const resolved = new Map<number, string>();
  await Promise.all(
    ownedPlaces(entries.map((entry) => entry.assets)).map(async (place) => {
      const holder = entries.find((entry) =>
        entry.assets.some((a) => a.location_type === 'other' && a.location_id === place.id)
      );
      const name =
        place.kind === 'station'
          ? await loadStationName(place.id)
          : holder
            ? await loadStructureNameNoRoster(holder.characterId, place.id)
            : null;
      if (name) resolved.set(place.id, name);
    })
  );
  return resolved;
}

export function useOwnedAtStation(enabled: boolean, scope: OwnedScope): OwnedAtStation {
  const load = useKeyedLoad(enabled ? 'owned' : null, loadEntries);
  const entries = load.status === 'failed' ? NO_ENTRIES : load.data;
  const lists = useMemo(() => entries?.map((entry) => entry.assets) ?? null, [entries]);
  const names = useAsyncLoad(useCallback(() => loadPlaceNames(entries ?? NO_ENTRIES), [entries]));

  const counts = useMemo(() => {
    if (!lists) return null;
    const count = (includeShips: boolean) =>
      scope === 'all'
        ? ownedAnywhere(lists, { includeShips })
        : ownedAtPlace(lists, scope, { includeShips });
    return { spare: count(false), withShips: count(true) };
  }, [lists, scope]);
  const places = useMemo(() => (lists ? ownedPlaces(lists) : NO_PLACES), [lists]);

  return {
    owned: counts?.spare ?? null,
    ownedWithShips: counts?.withShips ?? null,
    loading: enabled && counts === null,
    failed: load.status === 'failed',
    places,
    placeNames: names.data ?? NO_NAMES,
  };
}
