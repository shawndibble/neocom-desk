import { buildStarMapModel, type StarMapModel } from '@/engine/starMap/model';
import { memoizeAsync } from '@/lib/memoizeAsync';
import { useAsyncLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import { loadSolarSystemJumps, loadSolarSystems, loadStarMap } from '@/sde/loadMarketSde';

export const loadStarMapModel = memoizeAsync(() =>
  Promise.all([loadStarMap(), loadSolarSystems(), loadSolarSystemJumps()]).then(
    ([starMap, systems, jumps]) => buildStarMapModel(starMap, systems, jumps)
  )
);

export function useStarMapModel(): AsyncLoad<StarMapModel> {
  return useAsyncLoad(loadStarMapModel);
}
