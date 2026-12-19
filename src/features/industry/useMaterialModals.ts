import { useMemo, useState } from 'react';
import type { CharacterModifiers } from '@/engine/industry/characterModifiers';
import { mineralShortfall } from '@/engine/industry/oreBuyPlan';
import type { BpcSearchRow } from '@/engine/contracts/bpcSearch';
import type { CharacterBlueprint } from '@/esi/endpoints';
import type { MarketSnapshot } from './marketData';
import { buildRecipe, type MaterialTableRow } from './subBuildPlan';
import type { usePlanPricing } from './usePlanPricing';

interface MaterialModalsInput {
  visibleMaterials: readonly MaterialTableRow[];
  effectiveOwnedBlueprints: readonly CharacterBlueprint[];
  ownedBlueprints: readonly CharacterBlueprint[];
  corpBlueprints: ReturnType<typeof usePlanPricing>['corpBlueprints'];
  inventionMarket: ReturnType<typeof usePlanPricing>['inventionMarket'];
  modifiers: CharacterModifiers;
  snapshot: MarketSnapshot | null;
  communityRows: readonly BpcSearchRow[];
}

export function useMaterialModals({
  visibleMaterials,
  effectiveOwnedBlueprints,
  ownedBlueprints,
  corpBlueprints,
  inventionMarket,
  modifiers,
  snapshot,
  communityRows,
}: MaterialModalsInput) {
  const [recipeTypeId, setRecipeTypeId] = useState<number | null>(null);

  const [usedByTypeId, setUsedByTypeId] = useState<number | null>(null);

  const [mineralsOpen, setMineralsOpen] = useState(false);
  const shortfall = useMemo(() => mineralShortfall(visibleMaterials), [visibleMaterials]);
  const hasShortfall = Object.keys(shortfall).length > 0;

  const [acquisitionPickerTypeId, setAcquisitionPickerTypeId] = useState<number | null>(null);
  const acquisitionPickerTier = useMemo(
    () =>
      visibleMaterials.find((material) => material.typeID === acquisitionPickerTypeId)
        ?.acquisitionTier ?? null,
    [visibleMaterials, acquisitionPickerTypeId]
  );
  const openRecipe = useMemo(() => {
    const row = visibleMaterials.find((material) => material.typeID === recipeTypeId);
    return row ? buildRecipe(row) : null;
  }, [visibleMaterials, recipeTypeId]);

  const usedByTotal = useMemo(
    () => visibleMaterials.find((material) => material.typeID === usedByTypeId)?.quantity ?? null,
    [visibleMaterials, usedByTypeId]
  );

  return {
    setRecipeTypeId,
    usedByTotal,
    usedByTypeId,
    setUsedByTypeId,
    openRecipe,
    mineralsOpen,
    setMineralsOpen,
    shortfall,
    hasShortfall,
    acquisitionPickerTypeId,
    setAcquisitionPickerTypeId,
    acquisitionPickerTier,
    acquisitionPickerContext: {
      ownedBlueprints,
      effectiveOwnedBlueprints,
      corpBlueprints,
      inventionMarket,
      modifiers,
      snapshot,
      communityRows,
    },
  };
}
