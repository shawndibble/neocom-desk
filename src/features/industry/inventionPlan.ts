import type { BuildPlanRecord, InventionPlanSettings, ProductionRunRecord } from '@/db';

export type InventionPlanRecord = BuildPlanRecord & { invention: InventionPlanSettings };

export function isInventionPlan(plan: BuildPlanRecord): plan is InventionPlanRecord {
  return plan.invention !== undefined;
}

export function isManufacturingPlan(plan: BuildPlanRecord): boolean {
  return plan.invention === undefined;
}

export function isInventionRun(run: Pick<ProductionRunRecord, 'invention'>): boolean {
  return run.invention !== undefined;
}
