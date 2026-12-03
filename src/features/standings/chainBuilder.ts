import type { StandingChain } from '@/engine/standings';
import { loadCharacterStandingsResult } from '@/features/character/standings';
import { buildChain, type ChainTarget } from './buildChain';
import { loadCorporationFactions } from './corporationFactions';
import { loadStandingSkills } from './standingSkills';

export async function loadChainBuilder(
  characterId: number
): Promise<((target: ChainTarget) => StandingChain) | null> {
  const [result, skills] = await Promise.all([
    loadCharacterStandingsResult(characterId).catch(() => null),
    loadStandingSkills(characterId).catch(() => null),
  ]);
  if (!result?.available || !skills) return null;
  const corporationFactions = await loadCorporationFactions();
  return (target) => buildChain(target, result.entries, corporationFactions, skills.social);
}
