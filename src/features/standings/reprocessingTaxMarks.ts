import { corporationReprocessingTaxPct } from '@/engine/standings';
import { loadCharacterStandingsResult } from '@/features/character/standings';
import { loadNpcStations } from '@/sde/loadMarketSde';
import { stationReprocessingTake } from '@/sde/npcStations';
import { buildChain } from './buildChain';
import { loadCorporationFactions } from './corporationFactions';
import { loadStandingSkills } from './standingSkills';

export async function loadReprocessingTaxMarks(
  characterId: number,
  stationIds: readonly number[]
): Promise<Map<number, number>> {
  const marks = new Map<number, number>();
  const [result, skills] = await Promise.all([
    loadCharacterStandingsResult(characterId).catch(() => null),
    loadStandingSkills(characterId).catch(() => null),
  ]);
  if (!result?.available || !skills) return marks;
  const [stations, corporationFactions] = await Promise.all([
    loadNpcStations(),
    loadCorporationFactions(),
  ]);
  const stationById = new Map(stations.map((station) => [station.id, station]));
  for (const stationId of stationIds) {
    const station = stationById.get(stationId);
    if (station?.ownerCorporationId === undefined) continue;
    const target = { kind: 'corporation', id: station.ownerCorporationId } as const;
    const chain = buildChain(target, result.entries, corporationFactions, skills.social);
    const taxPct = corporationReprocessingTaxPct(stationReprocessingTake(station), chain);
    if (taxPct !== null) marks.set(stationId, taxPct);
  }
  return marks;
}
