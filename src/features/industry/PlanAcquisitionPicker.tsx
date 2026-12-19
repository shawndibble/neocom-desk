import { useCallback, useMemo, useRef, type ReactElement } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { BuildPlanRecord } from '@/db';
import type { CharacterModifiers } from '@/engine/industry/characterModifiers';
import type { AcquisitionTier, MaterialSourcing } from '@/engine/industry/types';
import type { BpcSearchRow } from '@/engine/contracts/bpcSearch';
import type { CharacterBlueprint } from '@/esi/endpoints';
import { BlueprintAcquisitionModal } from './BlueprintAcquisitionModal';
import { communityTierRows } from './blueprintAcquisitionRows';
import {
  inventionPlanFor,
  inventionPlanTierRow,
  type InventTierRow,
  type InventionPlanTierRow,
} from './blueprintAcquisitionSources';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';
import type { buildItemMenuProps } from './buildItemMenuProps';
import { loadInventionPlans } from './buildPlanStore';
import type { InventionMarket } from './inventionSources';
import { inventionQuoteFor } from './inventionSources';
import type { InventionPlanRecord } from './inventionPlan';
import type { MarketSnapshot } from './marketData';
import { createInventionPlan } from './newInventionPlan';
import { inventionPricingContextFor, type BuildPlanSources } from './resolveBuildPlan';
import { useResolvedInventionPlanModel } from './useInventionPlanModel';

function WithInventionPlanRow({
  plan,
  catalog,
  ownedBlueprints,
  children,
}: {
  plan: InventionPlanRecord;
  catalog: BlueprintCatalog;
  ownedBlueprints: readonly CharacterBlueprint[];
  children: (row: InventionPlanTierRow | null) => ReactElement;
}) {
  const { model } = useResolvedInventionPlanModel(plan, { catalog, ownedBlueprints });
  return children(model ? inventionPlanTierRow(plan, model) : null);
}

export type PlanPickerSources = Pick<
  PlanAcquisitionPickerProps,
  | 'ownedBlueprints'
  | 'effectiveOwnedBlueprints'
  | 'corpBlueprints'
  | 'inventionMarket'
  | 'modifiers'
  | 'snapshot'
  | 'communityRows'
>;

export interface PlanAcquisitionPickerProps {
  plan: BuildPlanRecord;
  blueprintTypeID: number;
  catalog: BlueprintCatalog;
  ownedBlueprints: readonly CharacterBlueprint[];
  effectiveOwnedBlueprints: readonly CharacterBlueprint[];
  corpBlueprints: BuildPlanSources['corpBlueprints'];
  inventionMarket: InventionMarket | null | undefined;
  modifiers: CharacterModifiers;
  snapshot: MarketSnapshot | null;
  communityRows: readonly BpcSearchRow[];
  currentTier: AcquisitionTier | null;
  itemMenuFor: ReturnType<typeof buildItemMenuProps>['itemMenuFor'];
  itemActionsFor: ReturnType<typeof buildItemMenuProps>['itemActionsFor'];
  onSourcingChange: (typeID: number, patch: MaterialSourcing) => void;
  onRunsChange: (runs: number) => void;
  onSearchBpcSourcing: (blueprintTypeID: number) => void;
  onClose: () => void;
}

export function PlanAcquisitionPicker({
  plan,
  blueprintTypeID,
  catalog,
  ownedBlueprints,
  effectiveOwnedBlueprints,
  corpBlueprints,
  inventionMarket,
  modifiers,
  snapshot,
  communityRows,
  currentTier,
  itemMenuFor,
  itemActionsFor,
  onSourcingChange,
  onRunsChange,
  onSearchBpcSourcing,
  onClose,
}: PlanAcquisitionPickerProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const ownedCopies = useMemo(
    () =>
      effectiveOwnedBlueprints
        .filter((b) => b.type_id === blueprintTypeID)
        .map((b) => ({ me: b.material_efficiency, te: b.time_efficiency, runs: b.runs })),
    [blueprintTypeID, effectiveOwnedBlueprints]
  );
  const communityCopies = useMemo(
    () =>
      communityTierRows(
        communityRows,
        blueprintTypeID,
        catalog.byBlueprintTypeID.get(blueprintTypeID)?.blueprint.activity === 'reaction'
          ? new Set([blueprintTypeID])
          : new Set()
      ),
    [blueprintTypeID, communityRows, catalog]
  );
  const invention = useMemo(() => {
    const ctx = inventionPricingContextFor(
      plan,
      { catalog, inventionMarket, ownedBlueprints, corpBlueprints, modifiers },
      snapshot
    );
    const result = ctx ? inventionQuoteFor(blueprintTypeID, ctx) : null;
    return result
      ? { result, t1BlueprintName: nameForType(catalog, result.recipe.t1BlueprintTypeID) }
      : null;
  }, [
    blueprintTypeID,
    plan,
    catalog,
    inventionMarket,
    ownedBlueprints,
    corpBlueprints,
    modifiers,
    snapshot,
  ]);

  const characterPlans = useLiveQuery(
    () => loadInventionPlans(plan.characterId),
    [plan.characterId]
  );
  const pickedPlanId =
    plan.materialSourcing?.[blueprintTypeID]?.acquisitionTierOverride?.invented?.planId;

  const planning = useRef(false);
  const planInvention = useCallback(
    async (row: InventTierRow, copies: number) => {
      if (planning.current) return;
      planning.current = true;
      try {
        const id = await createInventionPlan(plan.characterId, blueprintTypeID, {
          name: t('industry.invention.planName', {
            blueprint: nameForType(catalog, blueprintTypeID),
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
    [blueprintTypeID, plan.characterId, plan.id, catalog, t, navigate]
  );

  if (!characterPlans) return null;
  const inventionPlan = inventionPlanFor(characterPlans, blueprintTypeID, plan.id, pickedPlanId);

  const modal = (inventionPlanRow: InventionPlanTierRow | null) => (
    <BlueprintAcquisitionModal
      onClose={onClose}
      characterId={plan.characterId}
      blueprintTypeID={blueprintTypeID}
      blueprintName={nameForType(catalog, blueprintTypeID)}
      itemMenuFor={itemMenuFor}
      itemActionsFor={itemActionsFor}
      ownedCopies={ownedCopies}
      communityCopies={communityCopies}
      currentTier={currentTier}
      sourcing={plan.materialSourcing?.[blueprintTypeID]}
      onSourcingChange={onSourcingChange}
      onPickRuns={blueprintTypeID === plan.blueprintTypeID ? onRunsChange : undefined}
      onSearchBpcSourcing={onSearchBpcSourcing}
      planHubId={plan.hubId}
      invention={invention}
      inventionPlanRow={inventionPlanRow}
      onPlanInvention={(row, copies) => void planInvention(row, copies)}
    />
  );

  return inventionPlan ? (
    <WithInventionPlanRow plan={inventionPlan} catalog={catalog} ownedBlueprints={ownedBlueprints}>
      {modal}
    </WithInventionPlanRow>
  ) : (
    modal(null)
  );
}
