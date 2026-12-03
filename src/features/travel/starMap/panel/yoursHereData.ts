import { db } from '@/db';
import { readCachedRows } from '@/esi/cache';
import type {
  CharacterAsset,
  CharacterClones,
  CharacterPlanet,
  IndustryJob,
  MarketOrder,
} from '@/esi/endpoints';
import { yoursHere, type YoursHere } from '@/engine/starMap/yoursHere';
import { KEY as ASSETS_KEY } from '@/features/assets/assets';
import { KEY as CLONES_KEY } from '@/features/character/clones';
import { KEYS as ORDER_KEYS } from '@/features/character/orders';
import { readCachedStructures } from '@/features/character/structures';
import { KEYS as JOB_KEYS } from '@/features/industry/jobs';
import { KEYS as PI_KEYS } from '@/features/pi/data';
import { loadSystemStations } from '@/features/places';
import { readCachedAveragePriceByType } from '@/market/prices';

export interface YoursHereData {
  groups: YoursHere;
  placeNames: ReadonlyMap<number, string>;
}

export async function readYoursHere(systemId: number): Promise<YoursHereData | null> {
  const characters = await db.characters.toArray();
  if (characters.length === 0) return null;
  const ids = characters.map((character) => character.characterId);
  const [assets, clones, jobs, orders, planets, priceByTypeId, stationsBySystem] =
    await Promise.all([
      readCachedRows<CharacterAsset[]>(ids, ASSETS_KEY),
      readCachedRows<CharacterClones>(ids, CLONES_KEY),
      readCachedRows<IndustryJob[]>(ids, JOB_KEYS.jobs),
      readCachedRows<MarketOrder[]>(ids, ORDER_KEYS.open),
      readCachedRows<CharacterPlanet[]>(ids, PI_KEYS.planets),
      readCachedAveragePriceByType(),
      loadSystemStations(),
    ]);

  const placeNames = new Map(
    (stationsBySystem.get(systemId) ?? []).map((station) => [station.id, station.name])
  );
  const placeIds = new Set<number>();
  for (const { data } of assets.values()) {
    const itemIds = new Set(data.map((a) => a.item_id));
    for (const a of data) {
      if (
        a.location_type === 'other' ||
        (a.location_type === 'item' && !itemIds.has(a.location_id))
      )
        placeIds.add(a.location_id);
    }
  }
  for (const { data } of clones.values())
    for (const clone of data.jump_clones) placeIds.add(clone.location_id);
  for (const { data } of jobs.values()) for (const job of data) placeIds.add(job.facility_id);
  for (const { data } of orders.values()) for (const o of data) placeIds.add(o.location_id);
  const structures = await readCachedStructures([...placeIds].filter((id) => !placeNames.has(id)));
  for (const [id, structure] of structures) {
    if (structure.systemId === systemId) placeNames.set(id, structure.name);
  }

  return {
    groups: yoursHere({
      characters,
      systemId,
      isHere: (locationId) => placeNames.has(locationId),
      priceByTypeId,
      assets,
      clones,
      jobs,
      orders,
      planets,
    }),
    placeNames,
  };
}
