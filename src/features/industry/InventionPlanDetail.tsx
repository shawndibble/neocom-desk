import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, EmptyState, Panel, Spinner, useSlideOverRoom } from '@/components/ui';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { db, type InventionPlanSettings } from '@/db';
import type { BpcContractRow } from '@/engine/contracts/bpcSearch';
import { FACILITY_PRESETS } from '@/engine/industry/types';
import type { CharacterBlueprint } from '@/esi/endpoints';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';
import type { BuildPlanChange } from './buildPlanStore';
import type { CorpOwnedStockState } from './corpOwnedStock';
import { InventionCostsPanel } from './InventionCostsPanel';
import { InventionDecryptorPanel } from './InventionDecryptorPanel';
import { InventionInputsPanel } from './InventionInputsPanel';
import { InventionInventorsPanel } from './InventionInventorsPanel';
import { InventionPlanHero, InventionCopiesInput } from './InventionPlanHero';
import { InventionRunsPanel } from './InventionRunsPanel';
import { InventionSalePanel } from './InventionSalePanel';
import type { InventionPlanRecord } from './inventionPlan';
import type { OwnedStockSnapshot } from './ownedStockDetection';
import { comparableInventionAsks, withInventionSettings } from './inventionPlanEdits';
import { facilityContextFor } from './planFacilityContext';
import { planHref } from './planLinkClick';
import { planLocations } from './planLocations';
import { materialTypeIdKey, planSourcingPatches, typeIdsFromKey } from './planMaterialsView';
import type { PlanPatch } from './planPatch';
import { PlanSetupPanel, type PlanSetupSectionId } from './PlanSetupPanel';
import { PlanSetupStrip } from './PlanSetupStrip';
import { PlanHeroFooter } from './PlanVerdictHero';
import { useDerivedSecurityBand } from './useDerivedSecurityBand';
import { useInventionPlanModel } from './useInventionPlanModel';
import { usePlanStockDetection } from './usePlanOwnedStock';
import { useShoppingListCopy } from './useShoppingListCopy';

interface InventionPlanDetailProps {
  plan: InventionPlanRecord;
  catalog: BlueprintCatalog;
  ownedBlueprints: readonly CharacterBlueprint[];
  bpcRows: readonly BpcContractRow[];
  ownedStockSnapshot: OwnedStockSnapshot;
  corpOwnedStock: CorpOwnedStockState;
  onChange: (change: BuildPlanChange) => void;
}

export function InventionPlanDetail({
  plan,
  catalog,
  ownedBlueprints,
  bpcRows,
  ownedStockSnapshot,
  corpOwnedStock,
  onChange,
}: InventionPlanDetailProps) {
  const { t } = useTranslation();
  const [setupSection, setSetupSection] = useState<PlanSetupSectionId | null>(null);
  const [roomRef, roomStyle] = useSlideOverRoom();
  const hub = getTradeHub(plan.hubId) ?? DEFAULT_TRADE_HUB;
  const { buildSystem, buildLocationName } = planLocations(plan, hub.systemName, t);
  const facilityPreset = FACILITY_PRESETS[plan.facility];

  const update = (patch: PlanPatch) => onChange({ kind: 'edit', patch });
  const movePlan = (patch: PlanPatch) => update({ ...patch, costIndexOverridePct: undefined });
  const updateInvention = (change: Partial<InventionPlanSettings>) =>
    onChange({ kind: 'edit', patch: { invention: withInventionSettings(plan.invention, change) } });

  useDerivedSecurityBand(buildSystem?.id, hub.security, plan.security, (security) =>
    onChange({ kind: 'derived', patch: { security } })
  );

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
  const { model, status, slotsKnown, retry } = useInventionPlanModel(plan, {
    catalog,
    ownedBlueprints,
    comparableAsks: allAsks,
    buildContext,
  });
  const tierMe = model?.using.me ?? null;
  const tierRuns = model?.using.runs ?? null;
  const asks = useMemo(
    () =>
      tierMe === null || tierRuns === null
        ? allAsks
        : comparableInventionAsks(bpcRows, plan.blueprintTypeID, { me: tierMe, runs: tierRuns }),
    [bpcRows, plan.blueprintTypeID, tierMe, tierRuns, allAsks]
  );

  const inputTypeIdsKey = materialTypeIdKey(model?.inputs ?? []);
  const inputTypeIds = useMemo(() => typeIdsFromKey(inputTypeIdsKey), [inputTypeIdsKey]);
  const ownedStock = usePlanStockDetection(plan, inputTypeIds, ownedStockSnapshot, corpOwnedStock);

  const shopping = useShoppingListCopy(model !== null, model?.inputs ?? [], catalog, hub);

  const blueprintName = nameForType(catalog, plan.blueprintTypeID);
  const t1Name = model ? nameForType(catalog, model.t1BlueprintTypeID) : null;
  const copyFromText =
    t1Name === null
      ? t('common.unknown')
      : !plan.invention.copyFirst
        ? t('industry.inventionPage.copyFromCopies', { blueprint: t1Name })
        : model?.ownsT1Original
          ? t('industry.inventionPage.copyFromOriginal', { blueprint: t1Name })
          : t('industry.inventionPage.copyFromNoOriginal', { blueprint: t1Name });

  const setupStrip = (
    <PlanSetupStrip
      panelOpen={setupSection !== null}
      onEdit={() => setSetupSection('copy')}
      plan={plan}
      activity="manufacturing"
      hub={hub}
      facilityPreset={facilityPreset}
      buildSystemName={buildSystem?.name ?? null}
      buildLocationName={buildLocationName}
      includeReactions={false}
      reactionBuildSystemName={null}
      reactionBuildLocationName={null}
      reactionsInHighsec={false}
      resolvedMe={plan.me}
      resolvedTe={plan.te}
      lacksBlueprintRow={false}
      invention={{
        copyFrom: copyFromText,
        copyFromWarn: model !== null && plan.invention.copyFirst && !model.ownsT1Original,
        feeds: fedPlan ? (
          <Link to={planHref(fedPlan.id)} className={entityLinkClassName()}>
            {fedPlan.name}
          </Link>
        ) : null,
      }}
    />
  );

  const setupPanel = (
    <PlanSetupPanel
      section={setupSection}
      onClose={() => setSetupSection(null)}
      plan={plan}
      catalog={catalog}
      activity="manufacturing"
      hub={hub}
      facilityPreset={facilityPreset}
      buildSystem={buildSystem}
      buildLocationName={buildLocationName}
      costIndexMissing={status === 'ready' && model === null}
      snapshot={null}
      includeReactions={false}
      reactionBuildSystem={null}
      reactionBuildLocationName={null}
      reactionsInHighsec={false}
      bpcCoverage={null}
      groupSnapshot={null}
      update={update}
      movePlan={movePlan}
      toggleIncludeReactions={() => {}}
      invention={{
        copyFirst: plan.invention.copyFirst,
        copyFromText,
        onCopyFirstChange: (copyFirst) => updateInvention({ copyFirst }),
      }}
    />
  );

  const setCopiesWanted = (copiesWanted: number) =>
    updateInvention({ copiesWanted, attempts: undefined });

  if (!model) {
    return (
      <div ref={roomRef} style={roomStyle} className="space-y-4">
        {setupPanel}
        <Panel title={t('industry.setup')} padded={false}>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 p-4">
            <h2 className="text-base font-semibold">{blueprintName}</h2>
            <InventionCopiesInput value={plan.invention.copiesWanted} onCommit={setCopiesWanted} />
          </div>
          <PlanHeroFooter>{setupStrip}</PlanHeroFooter>
        </Panel>
        {status === 'loading' || status === 'idle' ? (
          <Spinner block="panel" label={t('industry.inventionPage.loading')} />
        ) : status === 'failed' ? (
          <EmptyState
            title={t('industry.inventionPage.loadFailed')}
            action={
              <Button size="sm" onClick={retry}>
                {t('common.retry')}
              </Button>
            }
          />
        ) : (
          <EmptyState
            title={t('industry.inventionPage.notReady')}
            hint={t('industry.inventionPage.notReadyHint')}
          />
        )}
      </div>
    );
  }

  const lead = model.inventors.find((i) => i.characterId === plan.characterId) ?? null;

  return (
    <div ref={roomRef} style={roomStyle} className="space-y-4">
      {setupPanel}
      <InventionPlanHero
        model={model}
        blueprintName={blueprintName}
        asks={asks}
        salePrice={plan.productSalePrice ?? null}
        footer={setupStrip}
        onCopiesWantedChange={setCopiesWanted}
        onAttemptsChange={(attempts) => updateInvention({ attempts })}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
        <InventionInputsPanel
          model={model}
          catalog={catalog}
          hub={hub}
          plan={plan}
          sourcing={plan.materialSourcing}
          shopping={shopping}
          detectedStock={ownedStock.detectedStock}
          detection={ownedStock.detection}
          corpAvailable={corpOwnedStock.available}
          update={update}
          onSourcingChange={(typeID, patch) =>
            onChange({ kind: 'sourcing', edits: [{ typeID, patch }] })
          }
          onOwnedStockChange={(changes) =>
            onChange({ kind: 'sourcing', edits: planSourcingPatches(changes) })
          }
        />
        <InventionCostsPanel model={model} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] xl:items-start">
        <InventionDecryptorPanel
          model={model}
          productName={
            model.productTypeID === null ? blueprintName : nameForType(catalog, model.productTypeID)
          }
          onRankForChange={(rankFor) => updateInvention({ rankFor })}
          onPick={(decryptorTypeID) => updateInvention({ decryptorTypeID })}
        />
        <div className="space-y-4">
          <InventionInventorsPanel
            model={model}
            leadId={lead?.characterId ?? null}
            slotsKnown={slotsKnown}
            onAttemptsChange={(attempts) => updateInvention({ attempts })}
          />
          <InventionSalePanel
            model={model}
            asks={asks}
            onSalePriceChange={(productSalePrice) => update({ productSalePrice })}
          />
        </div>
      </div>

      <InventionRunsPanel plan={plan} model={model} />
    </div>
  );
}
