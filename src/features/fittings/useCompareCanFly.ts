import { computeSkillGaps, fittingRequirementTypeIds } from '@/engine/fittings/skillGaps';
import type { Fitting, PilotProfile } from '@/engine/fittings/types';
import type { PlanEntry } from '@/engine/types';
import { loadRequirementsForTypes } from './skillRequirements';
import { useCompareAsync, type CompareAsyncResult } from './useCompareAsync';

export async function fittingMissingSkills(
  fitting: Fitting,
  skillLevels: PilotProfile['skillLevels']
): Promise<readonly PlanEntry[] | null> {
  const typeIds = fittingRequirementTypeIds(fitting);
  const { byType, unknownTypeIds } = await loadRequirementsForTypes(typeIds);
  const { missing } = computeSkillGaps(fitting, byType, skillLevels);
  if (missing.length > 0) return missing;
  return unknownTypeIds.length > 0 ? null : missing;
}

export async function fittingCanFly(
  fitting: Fitting,
  skillLevels: PilotProfile['skillLevels']
): Promise<boolean | null> {
  const missing = await fittingMissingSkills(fitting, skillLevels);
  return missing === null ? null : missing.length === 0;
}

function computeOne(fitting: Fitting, profile: PilotProfile) {
  return fittingMissingSkills(fitting, profile.skillLevels);
}

export function useCompareCanFly(
  fittings: readonly (Fitting | null)[],
  profile: PilotProfile | null
): CompareAsyncResult<readonly PlanEntry[]> {
  return useCompareAsync(fittings, profile, computeOne);
}
