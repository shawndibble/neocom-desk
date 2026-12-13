import { useMemo } from 'react';
import type { SkillPlanRecord } from '@/db';
import type { EngineSkill, TrainedSkill } from '@/engine/types';
import { cloneStateFor, useCloneStates } from '@/features/skills/cloneState';
import { usePlanEditorData } from '@/features/skills/planner/usePlanEditorData';
import { scheduleEntries } from '@/features/skills/ships/scheduleEntries';
import { plannedLevels } from '@/features/skills/skillRequirements';
import { useHydratedStore } from '@/lib/useHydratedStore';
import type { ScheduleEntries } from './useModuleUpgrades';

export function useTrainingSchedule(characterId: number) {
  const data = usePlanEditorData(characterId);
  const { catalog, trainedSkills, trainedSkillsKnown, attributes, implants } = data;
  const cloneStates = useCloneStates((state) => state.value);
  useHydratedStore(useCloneStates);
  const cloneState = cloneStateFor(cloneStates, characterId);
  const scheduleEntriesFor = useMemo(
    (): ScheduleEntries | null =>
      catalog && trainedSkillsKnown
        ? (entries) =>
            scheduleEntries(entries, {
              skills: catalog.engineSkills,
              trainedSkills,
              attributes,
              implants,
              cloneState,
            })
        : null,
    [catalog, trainedSkills, trainedSkillsKnown, attributes, implants, cloneState]
  );
  return { ...data, scheduleEntriesFor };
}

export function usePlannedLevels(
  plan: SkillPlanRecord | undefined,
  catalog: { engineSkills: ReadonlyMap<number, EngineSkill> } | null | undefined,
  trainedSkills: ReadonlyMap<number, TrainedSkill>,
  trainedSkillsKnown: boolean
): ReadonlyMap<number, number> {
  return useMemo(
    () =>
      plan
        ? plannedLevels(
            plan.entries,
            catalog && trainedSkillsKnown ? catalog.engineSkills : new Map(),
            trainedSkills
          )
        : new Map(),
    [plan, catalog, trainedSkills, trainedSkillsKnown]
  );
}
