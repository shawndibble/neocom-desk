import type { BuildPlanRecord, PlanBuildStrategy } from '@/db';
import { craftScope } from '@/engine/industry/craftScope';
import type { BuildGroupMember } from '@/engine/industry/groupRollup';
import { memberRecipeFor, type GroupRecipeSources } from './autoBuildGroup';

export interface BuildHereChoice {
  buildHere?: number[];
  buildStrategy?: PlanBuildStrategy;
}

export function groupBuildHerePatches(
  plans: readonly BuildPlanRecord[],
  planIds: ReadonlySet<string>,
  typeID: number,
  build: boolean
): { next: Map<string, BuildHereChoice>; previous: Map<string, BuildHereChoice> } {
  const next = new Map<string, BuildHereChoice>();
  const previous = new Map<string, BuildHereChoice>();
  for (const plan of plans) {
    const current = plan.buildHere ?? [];
    if (!planIds.has(plan.id) || current.includes(typeID) === build) continue;
    next.set(plan.id, {
      buildHere: build ? [...current, typeID] : current.filter((id) => id !== typeID),
      buildStrategy: 'custom',
    });
    previous.set(plan.id, { buildHere: plan.buildHere, buildStrategy: plan.buildStrategy });
  }
  return { next, previous };
}

export function buildablePlanIds(
  members: readonly BuildGroupMember[],
  plans: readonly BuildPlanRecord[],
  sources: GroupRecipeSources,
  typeID: number
): Set<string> {
  const byId = new Map(plans.map((plan) => [plan.id, plan]));
  const ids = new Set<string>();
  for (const member of members) {
    const plan = byId.get(member.planId);
    if (!plan || !member.tableMaterials.some((line) => line.typeID === typeID)) continue;
    const activity = sources.catalog.byBlueprintTypeID.get(plan.blueprintTypeID)?.blueprint
      .activity;
    const recipe = memberRecipeFor(plan, sources)(typeID);
    if (
      recipe &&
      craftScope(activity ?? 'manufacturing', plan.includeReactions ?? false).includes(
        recipe.method
      )
    ) {
      ids.add(plan.id);
    }
  }
  return ids;
}
