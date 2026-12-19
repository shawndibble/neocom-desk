import { useMemo, useState } from 'react';
import { mineralShortfall } from '@/engine/industry/oreBuyPlan';
import { buildRecipe, type MaterialTableRow } from './subBuildPlan';

export function useMaterialModals(visibleMaterials: readonly MaterialTableRow[]) {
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
  };
}
