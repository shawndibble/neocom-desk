import { useCallback, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type BuildPlanRecord } from '@/db';
import type { SkillLevels } from '@/engine/industry/types';
import { loadCharacterModifiers } from '@/features/character/characterModifiers';
import { useCharacters } from '@/features/character/useCharacters';
import { DEFAULT_PRICE_PERCENT } from '@/features/market/pricePercent';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';
import { idSetKey } from '@/lib/idSetKey';
import { useKeyedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import type { BlueprintCatalog } from './blueprintCatalog';
import { useBpcContractRows } from './buildPlanPricingInputs';
import type { InventionPlanRecord } from './inventionPlan';
import { comparableInventionAsks, type InventionAskRow } from './inventionPlanEdits';
import {
  inventionCostIndexMissing,
  inventionInventors,
  inventionPlanModel,
  type InventionPlanModel,
  type InventionPlanModelInput,
} from './inventionPlanModel';
import { loadInventionMarket } from './inventionSources';
import { loadMarketSnapshot } from './marketData';
import { facilityContextFor } from './planFacilityContext';
import { usePlanJobSlots } from './planJobSlots';

export interface InventionPlanModelOptions extends Pick<
  InventionPlanModelInput,
  'ownedBlueprints' | 'comparableAsks' | 'buildContext'
> {
  catalog: BlueprintCatalog;
}

export interface InventionPlanModelLoad {
  model: InventionPlanModel | null;
  status: AsyncLoad<unknown>['status'];
  costIndexMissing: boolean;
  slotsKnown: boolean;
  retry: () => void;
}

interface SourceKey {
  blueprintTypeID: number;
  hubId: InventionPlanRecord['hubId'];
  percent: number;
  buildSystemId: number | undefined;
}

async function loadSources(
  { blueprintTypeID, hubId, percent, buildSystemId }: SourceKey,
  catalog: BlueprintCatalog
) {
  const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
  const market = await loadInventionMarket(hub, [blueprintTypeID], percent);
  const recipe = market?.recipeFor(blueprintTypeID);
  if (!market || !recipe) return { market: null, snapshot: null };
  const materials = catalog.byBlueprintTypeID.get(blueprintTypeID)?.blueprint.materials ?? [];
  const typeIds = [
    ...new Set([
      ...materials.map((m) => m.typeID),
      ...recipe.datacores.map((d) => d.typeID),
      ...market.decryptors.map((d) => d.typeID),
    ]),
  ];
  const snapshot = await loadMarketSnapshot(hub, typeIds, buildSystemId, 'manufacturing', percent);
  return { market, snapshot };
}

async function loadSkillsByCharacter(
  characterIds: readonly number[]
): Promise<ReadonlyMap<number, SkillLevels>> {
  const byCharacter = new Map<number, SkillLevels>();
  const nowMs = Date.now();
  await mapWithConcurrencyLimit(characterIds, ESI_FANOUT_CONCURRENCY, async (characterId) => {
    byCharacter.set(characterId, (await loadCharacterModifiers(characterId, nowMs)).skills);
  });
  return byCharacter;
}

function combinedStatus(
  loads: readonly Pick<AsyncLoad<unknown>, 'status'>[]
): AsyncLoad<unknown>['status'] {
  if (loads.some((load) => load.status === 'failed')) return 'failed';
  if (loads.every((load) => load.status === 'ready')) return 'ready';
  return loads.some((load) => load.status === 'loading') ? 'loading' : 'idle';
}

export function useInventionPlanModel(
  plan: InventionPlanRecord,
  options: InventionPlanModelOptions
): InventionPlanModelLoad {
  const { catalog, ownedBlueprints, comparableAsks, buildContext } = options;
  const { blueprintTypeID, hubId, buildSystemId } = plan;
  const percent = plan.materialPricePct ?? DEFAULT_PRICE_PERCENT;
  const loader = useCallback(
    () => loadSources({ blueprintTypeID, hubId, percent, buildSystemId }, catalog),
    [blueprintTypeID, hubId, percent, buildSystemId, catalog]
  );
  const sources = useKeyedLoad(
    [blueprintTypeID, hubId, percent, buildSystemId ?? ''].join(':'),
    loader
  );
  const characters = useCharacters();
  const characterIds = useMemo(() => characters.map((c) => c.characterId), [characters]);
  const characterKey = idSetKey(characterIds);
  const skillsLoader = useCallback(
    () => loadSkillsByCharacter(characterIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `characterKey` is the id set's identity
    [characterKey]
  );
  const skills = useKeyedLoad(characterKey, skillsLoader);
  const slots = usePlanJobSlots(characterIds);

  const recipe = sources.data?.market?.recipeFor(plan.blueprintTypeID) ?? null;
  const inventors = useMemo(
    () =>
      recipe && skills.data
        ? inventionInventors({
            recipe,
            characters,
            skillsByCharacter: skills.data,
            slots,
            ownerId: plan.characterId,
          })
        : [],
    [recipe, characters, skills.data, slots, plan.characterId]
  );

  const skillsLoaded = skills.status === 'ready';
  const model = useMemo(() => {
    const market = sources.data?.market;
    if (!market || !skillsLoaded) return null;
    return inventionPlanModel({
      plan,
      catalog,
      market,
      snapshot: sources.data?.snapshot ?? null,
      inventors,
      ownedBlueprints,
      comparableAsks,
      buildContext,
    });
  }, [
    sources.data,
    skillsLoaded,
    plan,
    catalog,
    inventors,
    ownedBlueprints,
    comparableAsks,
    buildContext,
  ]);
  const retrySources = sources.retry;
  const retrySkills = skills.retry;
  const retry = useCallback(() => {
    retrySources();
    retrySkills();
  }, [retrySources, retrySkills]);

  return {
    model,
    status: combinedStatus([sources, skills]),
    costIndexMissing: inventionCostIndexMissing(
      sources.data?.snapshot ?? null,
      plan.invention.copyFirst
    ),
    slotsKnown: slots !== null,
    retry,
  };
}

export interface ResolvedInventionPlanModelLoad extends InventionPlanModelLoad {
  asks: InventionAskRow[];
  fedPlan: BuildPlanRecord | null | undefined;
}

export function useResolvedInventionPlanModel(
  plan: InventionPlanRecord,
  options: Pick<InventionPlanModelOptions, 'catalog' | 'ownedBlueprints'>
): ResolvedInventionPlanModelLoad {
  const bpcRows = useBpcContractRows(plan.characterId);
  const fedPlanId = plan.invention.feedsPlanId;
  const fedPlan = useLiveQuery(
    async () => (fedPlanId === undefined ? null : ((await db.buildPlans.get(fedPlanId)) ?? null)),
    [fedPlanId]
  );
  const buildContext = useMemo(
    () => (fedPlan ? facilityContextFor(fedPlan) : undefined),
    [fedPlan]
  );
  const allAsks = useMemo(
    () => comparableInventionAsks(bpcRows, plan.blueprintTypeID, { me: -1, runs: -1 }),
    [bpcRows, plan.blueprintTypeID]
  );
  const load = useInventionPlanModel(plan, {
    ...options,
    comparableAsks: allAsks,
    buildContext,
  });
  const tierMe = load.model?.using.me ?? null;
  const tierRuns = load.model?.using.runs ?? null;
  const asks = useMemo(
    () =>
      tierMe === null || tierRuns === null
        ? allAsks
        : comparableInventionAsks(bpcRows, plan.blueprintTypeID, { me: tierMe, runs: tierRuns }),
    [bpcRows, plan.blueprintTypeID, tierMe, tierRuns, allAsks]
  );
  return { ...load, asks, fedPlan };
}
