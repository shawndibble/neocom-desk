import { allVSkillLevels } from './pilotProfile';
import type { PilotProfile } from './types';

export type SkillBase = 'character' | 'all0' | 'allV';

export interface SkillOverrides {
  base: SkillBase;
  levels: Readonly<Record<number, number>>;
  planId?: string;
}

export const NO_SKILL_OVERRIDES: SkillOverrides = { base: 'character', levels: {} };

export function hasSkillOverrides(overrides: SkillOverrides): boolean {
  return (
    overrides.base !== 'character' ||
    overrides.planId !== undefined ||
    Object.keys(overrides.levels).length > 0
  );
}

export function withoutPlan({ base, levels }: SkillOverrides): SkillOverrides {
  return { base, levels };
}

function clampLevel(level: number): number {
  return Math.min(5, Math.max(0, Math.round(level)));
}

export function applySkillOverrides(
  profile: PilotProfile,
  overrides: SkillOverrides,
  allSkillTypeIds: readonly number[],
  planLevels: ReadonlyMap<number, number> = new Map()
): PilotProfile {
  if (!hasSkillOverrides(overrides)) return profile;
  const skillLevels =
    overrides.base === 'character'
      ? new Map(profile.skillLevels)
      : overrides.base === 'allV'
        ? allVSkillLevels(allSkillTypeIds)
        : new Map<number, number>();
  for (const [typeId, level] of planLevels) {
    skillLevels.set(typeId, Math.max(skillLevels.get(typeId) ?? 0, clampLevel(level)));
  }
  for (const [typeId, level] of Object.entries(overrides.levels)) {
    const clamped = clampLevel(level);
    if (clamped === 0) skillLevels.delete(Number(typeId));
    else skillLevels.set(Number(typeId), clamped);
  }
  return { ...profile, skillLevels };
}

export function withSkillLevel(
  overrides: SkillOverrides,
  skillTypeId: number,
  level: number | null
): SkillOverrides {
  const levels = { ...overrides.levels };
  if (level === null) delete levels[skillTypeId];
  else levels[skillTypeId] = clampLevel(level);
  return { ...overrides, levels };
}
