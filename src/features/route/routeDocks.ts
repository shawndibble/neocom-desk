import { useMemo } from 'react';
import { db } from '@/db';
import { corpCacheKey, readCached } from '@/esi/cache';
import type { CorporationStructure } from '@/esi/endpoints';
import { dockHullOf, docksBySystem, type DockPlace } from '@/engine/route/docks';
import { listCachedStructurePlaces } from '@/features/character/structures';
import { createLocalSetting } from '@/lib/useLocalSetting';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadNpcStations } from '@/sde/loadMarketSde';
import { useRouteShipMass } from './routeShip';

export const ROUTE_JUMP_DOCKS_KEY = 'routeJumpDocks';

export const useRouteJumpDocks = createLocalSetting<boolean>({
  key: ROUTE_JUMP_DOCKS_KEY,
  defaultValue: true,
});

async function loadCorpStructurePlaces(): Promise<DockPlace[]> {
  const readers = new Map<number, number[]>();
  for (const { characterId, corporationId } of await db.characters.toArray()) {
    if (corporationId !== undefined)
      readers.set(corporationId, [...(readers.get(corporationId) ?? []), characterId]);
  }
  const lists = await Promise.all(
    [...readers].map(async ([corporationId, characterIds]) => {
      for (const characterId of characterIds) {
        const list = await readCached<CorporationStructure[]>(
          characterId,
          corpCacheKey(corporationId, 'structures')
        ).catch(() => undefined);
        if (Array.isArray(list)) return list;
      }
      return undefined;
    })
  );
  return lists.flatMap((list) =>
    Array.isArray(list)
      ? list.map((structure): DockPlace => ({
          kind: 'structure',
          id: structure.structure_id,
          name: structure.name ?? '',
          systemId: structure.system_id,
          typeId: structure.type_id,
          source: 'corp',
        }))
      : []
  );
}

export interface DockPlaces {
  stamp: number;
  places: readonly DockPlace[];
}

let loads = 0;
let inFlight: Promise<DockPlaces> | null = null;

export function loadDockPlaces(): Promise<DockPlaces> {
  inFlight ??= readDockPlaces()
    .then((places) => ({ stamp: ++loads, places }))
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

async function readDockPlaces(): Promise<DockPlace[]> {
  const [stations, corp, seen] = await Promise.all([
    loadNpcStations(),
    loadCorpStructurePlaces().catch(() => []),
    listCachedStructurePlaces().catch(() => []),
  ]);
  return [
    ...stations.map((station): DockPlace => ({
      kind: 'station',
      id: station.id,
      name: station.name,
      systemId: station.systemId,
    })),
    ...corp,
    ...seen.map((structure): DockPlace => ({ kind: 'structure', ...structure, source: 'seen' })),
  ];
}

export interface RouteDocks {
  key: string | null;
  bySystem: ReadonlyMap<number, readonly DockPlace[]> | null;
  failed: boolean;
}

export function useDockPlaces(on: boolean) {
  return useKeyedLoad(on ? 'dockPlaces' : null, loadDockPlaces);
}

export function useRouteDocks(on = true): RouteDocks {
  const { ship } = useRouteShipMass();
  const places = useDockPlaces(on);
  const hull = dockHullOf(ship?.groupId ?? null);
  const bySystem = useMemo(
    () => (places.data ? docksBySystem(places.data.places, hull) : null),
    [places.data, hull]
  );
  return {
    key: places.data ? `${hull}@${places.data.stamp}` : null,
    bySystem,
    failed: places.status === 'failed',
  };
}
