import { useCallback, useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { BuildPlanRecord } from '@/db';
import type { CharacterBlueprint } from '@/esi/endpoints';
import type { BuildResult } from '@/engine/industry/types';
import type { TradeHub } from '@/market/hubs';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';
import { BlueprintAcquisitionModal } from './BlueprintAcquisitionModal';
import {
  inventionPlanTierRow,
  type InventTierRow,
  type InventionPlanTierRow,
} from './blueprintAcquisitionSources';
import type { InventionPlanRecord } from './inventionPlan';
import { createInventionPlan } from './newInventionPlan';
import { useResolvedInventionPlanModel } from './useInventionPlanModel';
import { BuildRecipeModal } from './BuildRecipeModal';
import { BuyOreDialog } from './buyOre/BuyOreDialog';
import type { buildItemMenuProps } from './buildItemMenuProps';
import type { PlanPatch } from './planPatch';
import { UsedByModal } from './UsedByModal';
import type { useMaterialModals } from './useMaterialModals';
import type { usePlanEdits } from './usePlanEdits';

function WithInventionPlanRow({
  plan,
  catalog,
  ownedBlueprints,
  children,
}: {
  plan: InventionPlanRecord;
  catalog: BlueprintCatalog;
  ownedBlueprints: readonly CharacterBlueprint[];
  children: (row: InventionPlanTierRow | null) => ReactElement | null;
}) {
  const { model } = useResolvedInventionPlanModel(plan, { catalog, ownedBlueprints });
  return children(model ? inventionPlanTierRow(plan, model) : null);
}

interface PlanMaterialModalsProps {
  modals: ReturnType<typeof useMaterialModals>;
  result: BuildResult;
  plan: BuildPlanRecord;
  catalog: BlueprintCatalog;
  hub: TradeHub;
  itemMenuFor: ReturnType<typeof buildItemMenuProps>['itemMenuFor'];
  itemActionsFor: ReturnType<typeof buildItemMenuProps>['itemActionsFor'];
  changeOneSourcing: ReturnType<typeof usePlanEdits>['changeOneSourcing'];
  update: (patch: PlanPatch) => void;
  onSearchBpcSourcing: (blueprintTypeID: number) => void;
}

export function PlanMaterialModals({
  modals,
  result,
  plan,
  catalog,
  hub,
  itemMenuFor,
  itemActionsFor,
  changeOneSourcing,
  update,
  onSearchBpcSourcing,
}: PlanMaterialModalsProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { acquisitionPickerTypeId, acquisitionPickerInventionPlan } = modals;
  const planning = useRef(false);
  const planInvention = useCallback(
    async (row: InventTierRow, copies: number) => {
      if (acquisitionPickerTypeId === null || planning.current) return;
      planning.current = true;
      try {
        const id = await createInventionPlan(plan.characterId, acquisitionPickerTypeId, {
          name: t('industry.invention.planName', {
            blueprint: nameForType(catalog, acquisitionPickerTypeId),
          }),
          copiesWanted: copies,
          decryptorTypeID: row.decryptor?.typeID ?? null,
          feedsPlanId: plan.id,
        });
        if (id) navigate(`/industry/plans/${id}`);
      } finally {
        planning.current = false;
      }
    },
    [acquisitionPickerTypeId, plan.characterId, plan.id, catalog, t, navigate]
  );
  const acquisitionModal = (inventionPlanRow: InventionPlanTierRow | null) =>
    acquisitionPickerTypeId === null ? null : (
      <BlueprintAcquisitionModal
        onClose={() => modals.setAcquisitionPickerTypeId(null)}
        characterId={plan.characterId}
        blueprintTypeID={acquisitionPickerTypeId}
        blueprintName={nameForType(catalog, acquisitionPickerTypeId)}
        itemMenuFor={itemMenuFor}
        itemActionsFor={itemActionsFor}
        ownedCopies={modals.acquisitionPickerOwnedCopies}
        communityCopies={modals.acquisitionPickerCommunity}
        currentTier={modals.acquisitionPickerTier}
        sourcing={plan.materialSourcing?.[acquisitionPickerTypeId]}
        onSourcingChange={changeOneSourcing}
        onPickRuns={
          acquisitionPickerTypeId === plan.blueprintTypeID ? (runs) => update({ runs }) : undefined
        }
        onSearchBpcSourcing={onSearchBpcSourcing}
        planHubId={plan.hubId}
        invention={modals.acquisitionPickerInvention}
        inventionPlanRow={inventionPlanRow}
        onPlanInvention={(row, copies) => void planInvention(row, copies)}
      />
    );
  return (
    <>
      {modals.buyOreOpen && (
        <BuyOreDialog
          open
          onClose={() => modals.setBuyOreOpen(false)}
          hub={hub}
          needs={modals.shortfall.needs}
          mineralsTotal={modals.shortfall.total}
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
      {acquisitionPickerInventionPlan ? (
        <WithInventionPlanRow
          plan={acquisitionPickerInventionPlan}
          catalog={catalog}
          ownedBlueprints={modals.ownedBlueprints}
        >
          {acquisitionModal}
        </WithInventionPlanRow>
      ) : (
        acquisitionModal(null)
      )}
    </>
  );
}
