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
  spare: ReadonlyMap<number, number> | null;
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

export function useOwnedAtStation(
  enabled: boolean,
  scope: OwnedScope,
  includeShips: boolean
): OwnedAtStation {
  const load = useKeyedLoad(enabled ? 'owned' : null, loadEntries);
  const entries = load.data;
  const lists = useMemo(() => entries?.map((entry) => entry.assets) ?? null, [entries]);
  const names = useAsyncLoad(useCallback(() => loadPlaceNames(entries ?? NO_ENTRIES), [entries]));

  const counts = useMemo(() => {
    if (!lists) return null;
    const count = (options: { includeShips: boolean }) =>
      scope === 'all' ? ownedAnywhere(lists, options) : ownedAtPlace(lists, scope, options);
    const spare = count({ includeShips: false });
    return { spare, owned: includeShips ? count({ includeShips }) : spare };
  }, [lists, scope, includeShips]);
  const places = useMemo(() => (lists ? ownedPlaces(lists) : NO_PLACES), [lists]);
  const failed = load.status === 'failed';

  return {
    owned: counts?.owned ?? null,
    spare: counts?.spare ?? null,
    loading: enabled && counts === null && !failed,
    failed,
    places,
    placeNames: names.data ?? NO_NAMES,
  };
}
