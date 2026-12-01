import { buildStarMapModel, type StarMapModel } from '@/engine/starMap/model';
import { useAsyncLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import {
  loadSolarSystemJumps,
  loadSolarSystems,
  loadStarMap,
  loadStationServices,
} from '@/sde/loadMarketSde';

let modelPromise: Promise<StarMapModel> | null = null;

export function loadStarMapModel(): Promise<StarMapModel> {
  modelPromise ??= Promise.all([
    loadStarMap(),
    loadSolarSystems(),
    loadSolarSystemJumps(),
    loadStationServices(),
  ])
    .then(([starMap, systems, jumps, services]) => {
      const stationSystemIds = new Set<number>();
      for (let i = 0; i < services.stations.length; i += 3)
        stationSystemIds.add(services.stations[i + 1]);
      return buildStarMapModel(starMap, systems, jumps, stationSystemIds);
    })
    .catch((err: unknown) => {
      modelPromise = null;
      throw err;
    });
  return modelPromise;
}

export function useStarMapModel(): AsyncLoad<StarMapModel> {
  return useAsyncLoad(loadStarMapModel);
}
