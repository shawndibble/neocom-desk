import { db, type BuildPlanRecord } from '@/db';
import { EMPTY_RIG_FIT } from '@/engine/industry/types';
import { loadBlueprintCatalog, type BlueprintCatalogEntry } from './blueprintCatalog';
import { createBuildPlans } from './buildPlanStore';
import {
  DEFAULT_ACTIVITY_FACILITY_DEFAULTS,
  loadActivityFacilityDefaults,
  type ActivityFacilityDefaults,
} from './facilityDefaults';
import { isInventionPlan, type InventionPlanRecord } from './inventionPlan';
import {
  latestUpdated,
  loadNewPlanHubInputs,
  mostRecentlyUpdatedPlan,
  newBuildPlan,
} from './newBuildPlan';

export interface NewInventionPlanOptions {
  name: string;
  copiesWanted?: number;
  copyFirst?: boolean;
  decryptorTypeID?: number | null;
  feedsPlanId?: string;
  updatedAt?: number;
}

export function newInventionPlan(
  characterId: number,
  t2Entry: BlueprintCatalogEntry,
  existing: readonly BuildPlanRecord[],
  options: NewInventionPlanOptions,
  facilityDefaults: ActivityFacilityDefaults = DEFAULT_ACTIVITY_FACILITY_DEFAULTS
): InventionPlanRecord {
  const fromInvention = latestUpdated(existing.filter(isInventionPlan));
  const base = newBuildPlan(
    characterId,
    t2Entry,
    null,
    fromInvention ?? mostRecentlyUpdatedPlan(existing),
    facilityDefaults,
    { name: options.name, runs: 1, me: 0, te: 0, updatedAt: options.updatedAt }
  );
  return {
    ...base,
    rigFit: fromInvention?.rigFit ?? EMPTY_RIG_FIT,
    invention: {
      copyFirst: options.copyFirst ?? true,
      copiesWanted: options.copiesWanted ?? 1,
      ...(options.decryptorTypeID !== undefined
        ? { decryptorTypeID: options.decryptorTypeID }
        : {}),
      ...(options.feedsPlanId !== undefined ? { feedsPlanId: options.feedsPlanId } : {}),
    },
  };
}

export async function createInventionPlan(
  characterId: number,
  t2BlueprintTypeID: number,
  options: NewInventionPlanOptions
): Promise<string | null> {
  const catalog = await loadBlueprintCatalog();
  const entry = catalog.byBlueprintTypeID.get(t2BlueprintTypeID);
  if (!entry) return null;
  const [existing, facilityDefaults] = await Promise.all([
    db.buildPlans.where('characterId').equals(characterId).toArray(),
    loadActivityFacilityDefaults(),
    loadNewPlanHubInputs(),
  ]);
  const plan = newInventionPlan(characterId, entry, existing, options, facilityDefaults);
  await createBuildPlans([plan]);
  return plan.id;
}
