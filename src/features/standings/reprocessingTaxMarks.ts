import { corporationReprocessingTaxPct } from '@/engine/standings';
import { loadNpcStations } from '@/sde/loadMarketSde';
import { stationReprocessingTake } from '@/sde/npcStations';
import { loadChainBuilder } from './chainBuilder';

export async function loadReprocessingTaxMarks(
  characterId: number,
  stationIds: readonly number[]
): Promise<Map<number, number>> {
  const marks = new Map<number, number>();
  const chainOf = await loadChainBuilder(characterId);
  if (!chainOf) return marks;
  const stationById = new Map((await loadNpcStations()).map((station) => [station.id, station]));
  for (const stationId of stationIds) {
    const station = stationById.get(stationId);
    if (station?.ownerCorporationId === undefined) continue;
    const chain = chainOf({ kind: 'corporation', id: station.ownerCorporationId });
    const taxPct = corporationReprocessingTaxPct(stationReprocessingTake(station), chain);
    if (taxPct !== null) marks.set(stationId, taxPct);
  }
  return marks;
}
