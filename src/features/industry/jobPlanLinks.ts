import type { BuildPlanRecord } from '@/db';
import { INDUSTRY_ACTIVITY } from '@/engine/industry/types';
import { isInventionPlan } from './inventionPlan';
import type { JobRow } from './activeJobColumns';
import { matchesProductionJob } from './logProductionFromJob';

type PlanJob = Pick<JobRow, 'activity_id' | 'blueprint_type_id' | 'product_type_id' | 'owner'>;

export function plansForJob(
  job: PlanJob,
  plans: readonly BuildPlanRecord[],
  sourceBlueprints: ReadonlyMap<number, number>
): BuildPlanRecord[] {
  if (job.owner === 'corporation') return [];
  switch (job.activity_id) {
    case INDUSTRY_ACTIVITY.manufacturing:
    case INDUSTRY_ACTIVITY.reaction:
      return plans.filter((plan) => matchesProductionJob(plan, job));
    case INDUSTRY_ACTIVITY.invention:
      return plans.filter(
        (plan) => isInventionPlan(plan) && plan.blueprintTypeID === job.product_type_id
      );
    case INDUSTRY_ACTIVITY.copying:
      return plans.filter(
        (plan) =>
          isInventionPlan(plan) &&
          sourceBlueprints.get(plan.blueprintTypeID) === job.blueprint_type_id
      );
    default:
      return [];
  }
}
