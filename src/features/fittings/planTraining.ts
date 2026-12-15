import type { SkillPlanRecord } from '@/db';
import type { ScheduleEntries } from './useModuleUpgrades';

export function planTraining(
  plan: SkillPlanRecord,
  scheduleEntriesFor: ScheduleEntries | null
): { levels: number; seconds: number } | null {
  if (!scheduleEntriesFor || plan.entries.length === 0) return null;
  try {
    const steps = scheduleEntriesFor(plan.entries);
    return (
      steps && {
        levels: steps.length,
        seconds: steps.reduce((total, step) => total + step.seconds, 0),
      }
    );
  } catch {
    return null;
  }
}
