import type { BuildPlanRecord } from '@/db';
import type { CharacterBlueprint } from '@/esi/endpoints';
import {
  fitToBuildPlans,
  type FitBlueprintLookup,
  type FitBlueprintResolution,
  type FitBuildCandidate,
  type FitToBuildPlansResult,
} from '@/engine/import/fitToBuildPlans';
import { looksLikeEftFit, parseEftFit, type EftFit } from '@/engine/import/eftFit';
import { parseAppraisalPaste } from '@/engine/market/appraisalPaste';
import type { ActivityFacilityDefaults } from './facilityDefaults';
import { findOwnedBlueprint } from './data';
import type { BlueprintCatalog, BlueprintCatalogEntry } from './blueprintCatalog';
import { newBuildPlan } from './newBuildPlan';
import { addBuildGroup, type BuildGroupsValue } from './buildGroups';
import { createBuildPlans } from './buildPlanStore';

const nameIndexes = new WeakMap<BlueprintCatalog, Map<string, number>>();

function nameIndexFor(catalog: BlueprintCatalog): Map<string, number> {
  const cached = nameIndexes.get(catalog);
  if (cached) return cached;
  const index = new Map<string, number>();
  for (const idStr in catalog.typesById) {
    const key = catalog.typesById[idStr].name.toLowerCase();
    if (!index.has(key)) index.set(key, Number(idStr));
  }
  nameIndexes.set(catalog, index);
  return index;
}

const blueprintIndexes = new WeakMap<BlueprintCatalog, Map<string, BlueprintCatalogEntry>>();

function blueprintIndexFor(catalog: BlueprintCatalog): Map<string, BlueprintCatalogEntry> {
  const cached = blueprintIndexes.get(catalog);
  if (cached) return cached;
  const index = new Map<string, BlueprintCatalogEntry>();
  for (const entry of catalog.entries) {
    const key = entry.blueprint.name.toLowerCase();
    if (!index.has(key)) index.set(key, entry);
  }
  blueprintIndexes.set(catalog, index);
  return index;
}

function resolutionOf(entry: BlueprintCatalogEntry): FitBlueprintResolution | null {
  if (entry.productTypeID === null) return null;
  return {
    blueprintTypeID: entry.blueprintTypeID,
    productTypeID: entry.productTypeID,
    productName: entry.productName,
    unitsPerRun: entry.blueprint.products[0]?.quantity ?? 1,
  };
}

export function fitBlueprintLookup(catalog: BlueprintCatalog): FitBlueprintLookup {
  const index = nameIndexFor(catalog);
  return (itemName) => {
    const typeID = index.get(itemName.trim().toLowerCase());
    if (typeID === undefined) return null;
    const entry = catalog.byProductTypeID.get(typeID);
    return entry ? resolutionOf(entry) : null;
  };
}

function listLookup(catalog: BlueprintCatalog): FitBlueprintLookup {
  const byProduct = fitBlueprintLookup(catalog);
  const blueprints = blueprintIndexFor(catalog);
  return (itemName) => {
    const blueprint = blueprints.get(itemName.trim().toLowerCase());
    return blueprint ? resolutionOf(blueprint) : byProduct(itemName);
  };
}

function itemListAsFit(text: string, catalog: BlueprintCatalog): EftFit {
  const blueprints = blueprintIndexFor(catalog);
  return {
    shipName: '',
    fitName: '',
    headerLine: 0,
    items: parseAppraisalPaste(text).map((entry) => ({
      name: entry.name,
      quantity: blueprints.has(entry.name.trim().toLowerCase()) ? 1 : entry.quantity,
      line: entry.lines[0],
    })),
    mutations: [],
    errors: [],
  };
}

export function previewFitImport(
  text: string,
  catalog: BlueprintCatalog,
  options: { includeCharges?: boolean } = {}
): FitToBuildPlansResult {
  if (looksLikeEftFit(text)) {
    return fitToBuildPlans(parseEftFit(text), fitBlueprintLookup(catalog), options);
  }
  return fitToBuildPlans(itemListAsFit(text, catalog), listLookup(catalog), {
    ...options,
    asList: true,
  });
}

export function fitImportGroupName(
  preview: FitToBuildPlansResult,
  labels: { withHull: (fit: string, ship: string) => string; untitled: string }
): string {
  const ship = preview.hull?.productName ?? null;
  if (preview.groupName && ship) return labels.withHull(preview.groupName, ship);
  return preview.groupName ?? ship ?? labels.untitled;
}

export interface FitImportPlanContext {
  characterId: number;
  catalog: BlueprintCatalog;
  ownedBlueprints: readonly CharacterBlueprint[];
  defaultsFrom: BuildPlanRecord | null;
  facilityDefaults: ActivityFacilityDefaults;
  assumedMe: number;
  assumedTe: number;
  buildGroupId: string;
}

function entryFor(
  catalog: BlueprintCatalog,
  candidate: FitBuildCandidate
): BlueprintCatalogEntry | null {
  return catalog.byBlueprintTypeID.get(candidate.blueprintTypeID) ?? null;
}

export function fitImportPlans(
  preview: FitToBuildPlansResult,
  context: FitImportPlanContext
): BuildPlanRecord[] {
  const now = Date.now();
  const make = (candidate: FitBuildCandidate, updatedAt: number): BuildPlanRecord | null => {
    const entry = entryFor(context.catalog, candidate);
    if (!entry) return null;
    return newBuildPlan(
      context.characterId,
      entry,
      findOwnedBlueprint(context.ownedBlueprints, candidate.blueprintTypeID),
      context.defaultsFrom,
      context.facilityDefaults,
      {
        runs: candidate.runs,
        assumedMe: context.assumedMe,
        assumedTe: context.assumedTe,
        buildGroupId: context.buildGroupId,
        updatedAt,
      }
    );
  };

  const plans: BuildPlanRecord[] = [];
  const hull = preview.hull ? make(preview.hull, now) : null;
  if (hull) plans.push(hull);
  preview.items.forEach((candidate, index) => {
    const plan = make(candidate, now - 1 - index);
    if (plan) plans.push(plan);
  });
  return plans;
}

export interface FitImportApplyContext extends Omit<FitImportPlanContext, 'buildGroupId'> {
  buildGroups: BuildGroupsValue;
  setBuildGroups: (value: BuildGroupsValue) => Promise<void>;
  groupName: string;
}

export async function applyFitImport(
  preview: FitToBuildPlansResult,
  context: FitImportApplyContext
): Promise<{ groupId: string } | null> {
  const buildGroupId = crypto.randomUUID();
  const newPlans = fitImportPlans(preview, { ...context, buildGroupId });
  if (newPlans.length === 0) return null;
  await context.setBuildGroups(
    addBuildGroup(context.buildGroups, context.characterId, {
      id: buildGroupId,
      name: context.groupName,
    })
  );
  await createBuildPlans(newPlans);
  return { groupId: buildGroupId };
}
