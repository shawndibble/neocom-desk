import { useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { create } from 'zustand';
import {
  NO_SKILL_OVERRIDES,
  applySkillOverrides,
  hasSkillOverrides,
  withoutPlan,
  type SkillOverrides,
} from '@/engine/fittings/skillOverrides';
import { seenBuffs, type SeenBurst } from '@/engine/fittings/commandBursts';
import type { EffectGroupFitting } from '@/engine/fittings/effectGroups';
import { combineProjections, projectsNothing } from '@/engine/fittings/projection';
import type { SupportRow } from '@/engine/fittings/support';
import type { PilotProfile, ProjectedEffects } from '@/engine/fittings/types';
import type { PlanEntry } from '@/engine/types';
import { db, type SkillPlanRecord } from '@/db';
import { plannedLevels } from '@/features/skills/skillRequirements';
import { loadSkillCatalog } from '@/features/skills/skillMap';
import { loadSkills } from '@/sde/loadSde';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useAbyssalWeather } from './abyssalWeatherSelection';
import type { StatsOptions } from './dogmaFittingEngine';

interface OverheatAllSelection {
  overheatAll: boolean;
  setOverheatAll: (overheatAll: boolean) => void;
}

export const useOverheatAll = create<OverheatAllSelection>((set) => ({
  overheatAll: false,
  setOverheatAll: (overheatAll) => set({ overheatAll }),
}));

interface SkillOverridesSelection {
  skills: SkillOverrides;
  setSkills: (skills: SkillOverrides) => void;
}

export const useSkillOverrides = create<SkillOverridesSelection>((set) => ({
  skills: NO_SKILL_OVERRIDES,
  setSkills: (skills) => set({ skills }),
}));

export interface ProjectedSource {
  id: string;
  name: string;
  count: number;
  projection: ProjectedEffects;
  support: SupportRow[];
}

interface ProjectedSourcesSelection {
  sources: ProjectedSource[];
  seen: SeenBurst[];
  groupId: string | null;
  kept: EffectGroupFitting[];
  setSources: (sources: ProjectedSource[]) => void;
  setSeen: (seen: SeenBurst[]) => void;
  setGroupId: (groupId: string | null) => void;
}

export const useProjectedSources = create<ProjectedSourcesSelection>((set) => ({
  sources: [],
  seen: [],
  groupId: null,
  kept: [],
  setSources: (sources) => set({ sources }),
  setSeen: (seen) => set({ seen }),
  setGroupId: (groupId) => set({ groupId }),
}));

export const NOTHING_PROJECTED = { sources: [], seen: [], groupId: null, kept: [] };

useActiveCharacter.subscribe((state, previous) => {
  if (state.activeCharacterId === previous.activeCharacterId) return;
  useProjectedSources.setState(NOTHING_PROJECTED);
  const { skills, setSkills } = useSkillOverrides.getState();
  if (skills.planId !== undefined) setSkills(withoutPlan(skills));
});

export function useAppliedPlan(): SkillPlanRecord | null {
  const planId = useSkillOverrides((state) => state.skills.planId);
  const found = useLiveQuery(
    async () =>
      planId === undefined ? null : { planId, plan: (await db.skillPlans.get(planId)) ?? null },
    [planId]
  );
  const current = found && found.planId === planId ? found : null;
  const deleted = current !== null && current.plan === null;
  useEffect(() => {
    if (!deleted) return;
    const { skills, setSkills } = useSkillOverrides.getState();
    setSkills(withoutPlan(skills));
  }, [deleted]);
  return current?.plan ?? null;
}

export interface StatsConditions {
  weatherTypeId: number | null;
  overheatAll: boolean;
  skills?: SkillOverrides;
  planEntries?: readonly PlanEntry[];
  projected?: ProjectedEffects;
}

export function useStatsConditions(): StatsConditions {
  const weatherTypeId = useAbyssalWeather((state) => state.weatherTypeId);
  const overheatAll = useOverheatAll((state) => state.overheatAll);
  const skills = useSkillOverrides((state) => state.skills);
  const sources = useProjectedSources((state) => state.sources);
  const seen = useProjectedSources((state) => state.seen);
  const planEntries = useAppliedPlan()?.entries;
  return useMemo(() => {
    const projected = combineProjections([
      ...sources,
      { projection: { buffs: seenBuffs(seen), effects: [] }, count: 1 },
    ]);
    return {
      weatherTypeId,
      overheatAll,
      ...(hasSkillOverrides(skills) ? { skills } : {}),
      ...(planEntries ? { planEntries } : {}),
      ...(projectsNothing(projected) ? {} : { projected }),
    };
  }, [weatherTypeId, overheatAll, skills, planEntries, sources, seen]);
}

const planLevelsCache = new WeakMap<readonly PlanEntry[], Promise<Map<number, number>>>();

function levelsOfPlan(entries: readonly PlanEntry[]): Promise<Map<number, number>> {
  const cached = planLevelsCache.get(entries);
  if (cached) return cached;
  const loading = loadSkillCatalog().then((catalog) =>
    plannedLevels(entries, catalog.engineSkills, new Map())
  );
  planLevelsCache.set(entries, loading);
  loading.catch(() => planLevelsCache.delete(entries));
  return loading;
}

export function pilotUnder(
  profile: PilotProfile,
  conditions: StatsConditions
): PilotProfile | Promise<PilotProfile> {
  const skills = conditions.skills;
  if (!skills || !hasSkillOverrides(skills)) return profile;
  const { planEntries } = conditions;
  if (skills.base !== 'allV' && !planEntries) return applySkillOverrides(profile, skills, []);
  return Promise.all([
    skills.base === 'allV' ? loadSkills() : [],
    planEntries ? levelsOfPlan(planEntries) : undefined,
  ]).then(([all, planLevels]) =>
    applySkillOverrides(
      profile,
      skills,
      all.map((skill) => skill.typeID),
      planLevels
    )
  );
}

export function statsOptions(conditions: StatsConditions): StatsOptions {
  return {
    ...(conditions.weatherTypeId === null ? {} : { weatherTypeId: conditions.weatherTypeId }),
    ...(conditions.overheatAll ? { overheatAll: true } : {}),
    ...(conditions.projected ? { incoming: conditions.projected } : {}),
  };
}
