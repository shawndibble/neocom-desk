import type { BuildPlanRecord } from '@/db';
import type { BuildResult } from '@/engine/industry/types';
import type { TradeHub } from '@/market/hubs';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';
import { BuildRecipeModal } from './BuildRecipeModal';
import { PlanAcquisitionPicker, type PlanPickerSources } from './PlanAcquisitionPicker';
import { MineralSourcingDialog } from './mineralSourcing/MineralSourcingDialog';
import type { CorpOwnedStockState } from './corpOwnedStock';
import type { buildItemMenuProps } from './buildItemMenuProps';
import type { PlanPatch } from './planPatch';
import { UsedByModal } from './UsedByModal';
import type { useMaterialModals } from './useMaterialModals';
import type { usePlanEdits } from './usePlanEdits';

interface PlanMaterialModalsProps {
  modals: ReturnType<typeof useMaterialModals>;
  pickerSources: PlanPickerSources;
  result: BuildResult;
  plan: BuildPlanRecord;
  catalog: BlueprintCatalog;
  hub: TradeHub;
  corpOwnedStock: CorpOwnedStockState;
  itemMenuFor: ReturnType<typeof buildItemMenuProps>['itemMenuFor'];
  itemActionsFor: ReturnType<typeof buildItemMenuProps>['itemActionsFor'];
  changeOneSourcing: ReturnType<typeof usePlanEdits>['changeOneSourcing'];
  update: (patch: PlanPatch) => void;
  onSearchBpcSourcing: (blueprintTypeID: number) => void;
}

export function PlanMaterialModals({
  modals,
  pickerSources,
  result,
  plan,
  catalog,
  hub,
  corpOwnedStock,
  itemMenuFor,
  itemActionsFor,
  changeOneSourcing,
  update,
  onSearchBpcSourcing,
}: PlanMaterialModalsProps) {
  const { acquisitionPickerTypeId } = modals;
  return (
    <>
      {modals.mineralsOpen && (
        <MineralSourcingDialog
          open
          onClose={() => modals.setMineralsOpen(false)}
          hub={hub}
          needs={modals.shortfall}
          plan={plan}
          corpOwnedStock={corpOwnedStock}
        />
      )}
      <BuildRecipeModal
        recipe={modals.openRecipe}
        onClose={() => modals.setRecipeTypeId(null)}
        nameFor={(typeID) => nameForType(catalog, typeID)}
        onOpenRecipe={modals.setRecipeTypeId}
        itemMenuFor={itemMenuFor}
        itemActionsFor={itemActionsFor}
      />
      <UsedByModal
        typeID={modals.usedByTypeId}
        tableTotal={modals.usedByTotal}
        onClose={() => modals.setUsedByTypeId(null)}
        materials={result.materials}
        mainJob={{
          typeID: catalog.byBlueprintTypeID.get(plan.blueprintTypeID)?.productTypeID ?? 0,
          runs: plan.runs,
        }}
        nameFor={(typeID) => nameForType(catalog, typeID)}
        itemMenuFor={itemMenuFor}
        itemActionsFor={itemActionsFor}
      />
      {acquisitionPickerTypeId !== null && (
        <PlanAcquisitionPicker
          {...pickerSources}
          plan={plan}
          blueprintTypeID={acquisitionPickerTypeId}
          catalog={catalog}
          currentTier={modals.acquisitionPickerTier}
          itemMenuFor={itemMenuFor}
          itemActionsFor={itemActionsFor}
          onSourcingChange={changeOneSourcing}
          onRunsChange={(runs) => update({ runs })}
          onSearchBpcSourcing={onSearchBpcSourcing}
          onClose={() => modals.setAcquisitionPickerTypeId(null)}
        />
      )}
    </>
  );
}
