import { useCallback, useMemo } from 'react';
import { maxJobSlots, runningJobCountsByCategory } from '@/engine/industry/jobSlots';
import { useCharacterModifiersByCharacter } from '@/features/character/characterModifiers';
import { useCharacters } from '@/features/character/useCharacters';
import { DEFAULT_PRICE_PERCENT } from '@/features/market/pricePercent';
import { useKeyedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import type { BlueprintCatalog } from './blueprintCatalog';
import type { InventionPlanRecord } from './inventionPlan';
import {
  inventionCostIndexMissing,
  inventionPlanModel,
  type InventionInventorInput,
  type InventionPlanModel,
  type InventionPlanModelInput,
} from './inventionPlanModel';
import { inventionSkillLevels, loadInventionMarket } from './inventionSources';
import { loadMarketSnapshot } from './marketData';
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
  const modifiers = useCharacterModifiersByCharacter(characterIds);
  const slots = usePlanJobSlots(characterIds);

  const recipe = sources.data?.market?.recipeFor(plan.blueprintTypeID) ?? null;
  const inventors = useMemo((): InventionInventorInput[] => {
    if (!recipe) return [];
    return characters.flatMap((character) => {
      const skills = modifiers.get(character.characterId)?.skills;
      if (!skills) return [];
      const levels = inventionSkillLevels(recipe, skills);
      const trained =
        levels.science.every((level) => level > 0) &&
        (recipe.encryptionSkill === null || levels.encryption > 0);
      if (!trained && character.characterId !== plan.characterId) return [];
      const slotCharacter = slots?.characters.find((c) => c.characterId === character.characterId);
      const max = slotCharacter ? maxJobSlots(slotCharacter.skills).science : 1;
      const running = slotCharacter
        ? runningJobCountsByCategory(slotCharacter.jobs, slots!.loadedAtMs).science
        : 0;
      return [
        {
          characterId: character.characterId,
          name: character.name,
          skills,
          freeScienceSlots: Math.max(0, max - running),
          maxScienceSlots: max,
        },
      ];
    });
  }, [recipe, characters, modifiers, slots, plan.characterId]);

  const skillsLoaded = characterIds.every((id) => modifiers.has(id));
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

  return {
    model,
    status: sources.status === 'ready' && !skillsLoaded ? 'loading' : sources.status,
    costIndexMissing: inventionCostIndexMissing(
      sources.data?.snapshot ?? null,
      plan.invention.copyFirst
    ),
    slotsKnown: slots !== null,
    retry: sources.retry,
  };
}
