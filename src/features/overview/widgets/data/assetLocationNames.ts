import type { AssetLocationValue } from '@/engine/netWorth/assetLocations';
import { loadStationName } from '@/features/character/stations';
import { loadStructureName } from '@/features/character/structures';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';

export interface NamedAssetLocation extends AssetLocationValue {
  name: string | null;
}

export interface LocatedAssets {
  characterId: number;
  locations: readonly AssetLocationValue[];
}

export async function assetLocationNames(
  located: readonly LocatedAssets[]
): Promise<Map<string, string>> {
  const wanted = new Map<string, { characterId: number; place: AssetLocationValue }>();
  for (const record of located) {
    for (const place of record.locations) {
      const key = `${place.kind}:${place.id}`;
      if ((place.kind === 'station' || place.kind === 'structure') && !wanted.has(key)) {
        wanted.set(key, { characterId: record.characterId, place });
      }
    }
  }
  const names = new Map<string, string>();
  await mapWithConcurrencyLimit([...wanted], ESI_FANOUT_CONCURRENCY, async ([key, want]) => {
    const name = await (
      want.place.kind === 'station'
        ? loadStationName(want.place.id)
        : loadStructureName(want.characterId, want.place.id)
    ).catch(() => null);
    if (name) names.set(key, name);
  });
  return names;
}

export async function nameAssetLocations(
  characterId: number,
  locations: readonly AssetLocationValue[]
): Promise<NamedAssetLocation[]> {
  const names = await assetLocationNames([{ characterId, locations }]);
  return locations.map((place) => ({
    ...place,
    name: names.get(`${place.kind}:${place.id}`) ?? null,
  }));
}
