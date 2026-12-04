import { getUniverseRegion } from '@/sde/universeRecords';
import { loadStaticEntity } from '@/esi/cache';
import { loadStarMap } from '@/sde/loadMarketSde';

export async function loadRegionName(regionId: number): Promise<string | null> {
  const baked = (await loadStarMap().catch(() => null))?.regions[regionId];
  if (baked) return baked;
  const result = await loadStaticEntity('bpc-region', regionId, getUniverseRegion);
  return result?.data?.name ?? null;
}
