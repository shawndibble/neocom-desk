import { useEffect, useMemo } from 'react';
import { db } from '@/db';
import { corpCacheKey, readCached } from '@/esi/cache';
import type { CorporationStructure } from '@/esi/endpoints';
import { dockHullOf, docksBySystem, type DockHull, type DockPlace } from '@/engine/route/docks';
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
  const characters = await db.characters.toArray();
  const lists = await Promise.all(
    characters.map(({ characterId, corporationId }) =>
      corporationId === undefined
        ? Promise.resolve(undefined)
        : readCached<CorporationStructure[]>(
            characterId,
            corpCacheKey(corporationId, 'structures')
          ).catch(() => undefined)
    )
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

export async function loadDockPlaces(): Promise<DockPlace[]> {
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
  hull: DockHull;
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
    () => (places.data ? docksBySystem(places.data, hull) : null),
    [places.data, hull]
  );
  return { hull, bySystem, failed: places.status === 'failed' };
}

export function useRouteJumpDocksSetting(): { enabled: boolean; hydrated: boolean } {
  useEffect(() => {
    void useRouteJumpDocks.getState().hydrate();
  }, []);
  const enabled = useRouteJumpDocks((state) => state.value);
  const hydrated = useRouteJumpDocks((state) => state.hydrated);
  return { enabled, hydrated };
}
