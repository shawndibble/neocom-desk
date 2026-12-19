import type { BuildPlanRecord, PlanBuildStrategy } from '@/db';
import type { BuildResult } from '@/engine/industry/types';
import type { BuildGroup } from './buildGroups';
import type { ComparedBuildRow } from './useComparedBuildResults';

export interface GroupPlanFigures {
  planId: string;
  name: string;
  runs: number;
  bought: boolean;
  settled: boolean;
  buildCost: number | null;
  buildIsFloor: boolean;
  buyCost: number | null;
  blueprint: BuildResult['materials'][number] | null;
}

export function groupPlanFigures(
  group: Pick<BuildGroup, 'boughtPlanIds'>,
  plans: readonly BuildPlanRecord[],
  rowByPlanId: ReadonlyMap<string, ComparedBuildRow>
): GroupPlanFigures[] {
  const bought = new Set(group.boughtPlanIds);
  return plans.map((plan) => {
    const row = rowByPlanId.get(plan.id);
    const result = row?.groupResult ?? null;
    return {
      planId: plan.id,
      name: plan.name,
      runs: plan.runs,
      bought: bought.has(plan.id),
      settled: result !== null,
      buildCost: result?.totalCost ?? null,
      buildIsFloor: result?.unpriceable ?? false,
      buyCost: result?.buyCost ?? null,
      blueprint:
        result?.materials.find(
          (m) => m.acquisitionTier !== undefined && m.typeID === plan.blueprintTypeID
        ) ?? null,
    };
  });
}

export function cheaperWay({
  buildCost,
  buildIsFloor,
  buyCost,
}: Pick<GroupPlanFigures, 'buildCost' | 'buildIsFloor' | 'buyCost'>): 'build' | 'buy' | null {
  if (buildCost === null || buyCost === null) return null;
  if (buyCost < buildCost) return 'buy';
  return buildIsFloor || buyCost === buildCost ? null : 'build';
}

export function planStrategyOf(
  plan: Pick<BuildPlanRecord, 'buildStrategy' | 'buildHere'>,
  fallback: PlanBuildStrategy = 'cost-effective'
): PlanBuildStrategy {
  return plan.buildStrategy ?? ((plan.buildHere?.length ?? 0) > 0 ? 'custom' : fallback);
}

export function groupStrategy(
  group: Pick<BuildGroup, 'autoBuildDefault'>,
  plans: readonly BuildPlanRecord[]
): PlanBuildStrategy {
  const values = new Set(
    plans.map((plan) => planStrategyOf(plan, group.autoBuildDefault?.strategy))
  );
  const [only] = values;
  return values.size === 1 && only ? only : 'custom';
}
