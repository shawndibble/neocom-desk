import { buildStarMapModel, type StarMapModel } from '@/engine/starMap/model';
import { decodeStations } from '@/engine/starMap/nearest';
import { memoizeAsync } from '@/lib/memoizeAsync';
import { useAsyncLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import {
  loadSolarSystemJumps,
  loadSolarSystems,
  loadStarMap,
  loadStationServices,
} from '@/sde/loadMarketSde';

export const loadStarMapModel = memoizeAsync(() =>
  Promise.all([
    loadStarMap(),
    loadSolarSystems(),
    loadSolarSystemJumps(),
    loadStationServices(),
  ]).then(([starMap, systems, jumps, services]) =>
    buildStarMapModel(
      starMap,
      systems,
      jumps,
      new Set(decodeStations(services).map((s) => s.systemId))
    )
  )
);

export function useStarMapModel(): AsyncLoad<StarMapModel> {
  return useAsyncLoad(loadStarMapModel);
}
