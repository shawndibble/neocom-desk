import type { BuildPlanRecord } from '@/db';
import { isInventionPlan } from './inventionPlan';
import type { ActiveJob } from './jobs';
import { matchesProductionJob } from './logProductionFromJob';

const MANUFACTURING = 1;
const COPYING = 5;
const INVENTION = 8;
const REACTION = 11;

type PlanJob = Pick<ActiveJob, 'activity_id' | 'blueprint_type_id' | 'product_type_id'>;

export function plansForJob(
  job: PlanJob,
  plans: readonly BuildPlanRecord[],
  sourceBlueprints: ReadonlyMap<number, number>
): BuildPlanRecord[] {
  switch (job.activity_id) {
    case MANUFACTURING:
    case REACTION:
      return plans.filter((plan) => matchesProductionJob(plan, job));
    case INVENTION:
      return plans.filter(
        (plan) => isInventionPlan(plan) && plan.blueprintTypeID === job.product_type_id
      );
    case COPYING:
      return plans.filter(
        (plan) =>
          isInventionPlan(plan) &&
          sourceBlueprints.get(plan.blueprintTypeID) === job.blueprint_type_id
      );
    default:
      return [];
  }
}
