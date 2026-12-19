import { useCallback, useMemo, useRef, useState } from 'react';
import { InlineError } from '@/components/ui/InlineError';
import { useTranslation } from 'react-i18next';
import {
  Button,
  EmptyState,
  LiveStatus,
  Modal,
  Panel,
  Spinner,
  Toast,
  Tooltip,
} from '@/components/ui';
import type { BuildPlanRecord } from '@/db';
import type { CharacterModifiers } from '@/engine/industry/characterModifiers';
import type { DepthPrice } from '@/engine/industry/depthPrice';
import type { BuildStrategy } from '@/engine/industry/autoMakeOrBuy';
import type { OwnedStockScope } from '@/engine/industry/ownedStock';
import { type MaterialCostLine, type MaterialSourcing } from '@/engine/industry/types';
import { hasShoppingList, shoppingListText } from '@/engine/industry/shoppingList';
import type { CharacterBlueprint } from '@/esi/endpoints';
import { writeToClipboard } from '@/lib/clipboard';
import { iskToneClass } from '@/features/character/format';
import { cx } from '@/lib/cx';
import { formatIskCompact } from '@/lib/isk';
import { useIsNarrow } from '@/lib/useIsNarrow';
import { useStickyClearance } from '@/lib/useStickyClearance';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import type { PiData } from '@/sde/types';
import { nameForType, toIndustryBlueprint, type BlueprintCatalog } from './blueprintCatalog';
import type { BuildGroup } from './buildGroups';
import type { BuildPlanPricingInputs } from './buildPlanPricingInputs';
import { AutoBuildControl } from './AutoBuildControl';
import { GroupCraftedPanel } from './GroupCraftedPanel';
import { GroupMaterialsPanel } from './GroupMaterialsPanel';
import type { CorpOwnedStockState } from './corpOwnedStock';
import { buildablePlanIds, groupBuildHerePatches, type BuildHereChoice } from './groupBuildHere';
import { GroupByProduct } from './GroupByProduct';
import { GroupRunOrder } from './GroupRunOrder';
import { MaterialsLayoutSwitch } from './MaterialsLayoutSwitch';
import { useMaterialsLayout } from './materialsLayout';
import { GroupBiggestLoss } from './GroupBiggestLoss';
import { GroupCostPanel } from './GroupCostPanel';
import { GroupPlansPanel } from './GroupPlansPanel';
import { GroupPlanTierPicker } from './GroupPlanTierPicker';
import { GroupSetupPanel } from './GroupSetupPanel';
import { GroupSummaryCard } from './GroupSummaryCard';
import { groupPlanFigures, groupStrategy } from './groupPlanFigures';
import { hubLabel } from './groupHubLabel';
import { computeGroupRollup } from './groupRollupView';
import type { OwnedStockSnapshot } from './ownedStockDetection';
import { RetargetGroupDialog, type RetargetTarget } from './RetargetGroupDialog';
import { useComparedBuildResults } from './useComparedBuildResults';
import { useGroupAutoBuild } from './useGroupAutoBuild';
import { useGroupBuyRows } from './useGroupBuyRows';

const GROUP_COPY = 'group';

type CopyStatus = 'copied' | 'failed';

interface BuildGroupPanelProps {
  group: BuildGroup;
  plans: readonly BuildPlanRecord[];
  catalog: BlueprintCatalog;
  pi: PiData | null;
  ownedBlueprints: readonly CharacterBlueprint[];
  modifiers: CharacterModifiers;
  pricingInputs: BuildPlanPricingInputs;
  ownedStockSnapshot: OwnedStockSnapshot;
  onOpenPlan: (planId: string) => void;
  onRetarget: (target: RetargetTarget, planIds: string[]) => void;
  onAutoBuild: (options: { strategy: BuildStrategy; depth: number }) => Promise<number | void>;
  onOwnedStockChange: (ownedStock: Record<number, number>) => void;
  onOwnedStockScopeChange: (scope: OwnedStockScope | undefined) => void;
  onBoughtChange: (planId: string, bought: boolean) => void;
  corpOwnedStock: CorpOwnedStockState;
  onBuildHere: (changes: ReadonlyMap<string, BuildHereChoice>) => void;
  onSourcingChange: (planId: string, typeID: number, patch: MaterialSourcing) => void;
  onRunsChange: (planId: string, runs: number) => void;
  onSearchBpcSourcing: (blueprintTypeID: number) => void;
}

export function BuildGroupPanel({
  group,
  plans,
  catalog,
  pi,
  ownedBlueprints,
  modifiers,
  pricingInputs,
  ownedStockSnapshot,
  onOpenPlan,
  onRetarget,
  onAutoBuild,
  onOwnedStockChange,
  onOwnedStockScopeChange,
  onBoughtChange,
  corpOwnedStock,
  onBuildHere,
  onSourcingChange,
  onRunsChange,
  onSearchBpcSourcing,
}: BuildGroupPanelProps) {
  const { t } = useTranslation();
  const { copied: copyState, flash: flashCopy } = useCopyFeedback<{
    key: string;
    status: CopyStatus;
  }>(2000);
  const [retargeting, setRetargeting] = useState(false);
  const [applyingAutoBuild, setApplyingAutoBuild] = useState(false);
  const [autoBuildToast, setAutoBuildToast] = useState<string | null>(null);
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [tierPlanId, setTierPlanId] = useState<string | null>(null);
  const narrow = useIsNarrow();
  const rows = useComparedBuildResults({
    plans,
    catalog,
    pi,
    ownedBlueprints,
    modifiers,
    pricingInputs,
    computeGroupResult: true,
    groupDepthPrices: true,
    boughtPlanIds: group.boughtPlanIds,
  });
  const autoBuild = useGroupAutoBuild({
    plans,
    catalog,
    pi,
    ownedBlueprints,
    modifiers,
    pricingInputs,
  });

  const rowByPlanId = useMemo(() => new Map(rows.map((r) => [r.planId, r])), [rows]);
  const view = useMemo(
    () => computeGroupRollup(group, plans, rowByPlanId),
    [group, plans, rowByPlanId]
  );
  const { members, rollup } = view;
  const { buyRows, craftedTypeIds, groupVolume } = useGroupBuyRows(view, catalog);

  const depthByType = useMemo(() => {
    const byType = new Map<number, DepthPrice>();
    for (const row of rows) {
      for (const [typeID, walk] of row.depth ?? [])
        if (!byType.has(typeID)) byType.set(typeID, walk);
    }
    return byType;
  }, [rows]);

  const figures = useMemo(
    () => groupPlanFigures(group, plans, rowByPlanId),
    [group, plans, rowByPlanId]
  );
  const strategy = groupStrategy(group, plans);
  const viewSwitch = <MaterialsLayoutSwitch viewKey="industry.groupViews" inHeader />;
  const tierPlan = plans.find((plan) => plan.id === tierPlanId);
  const tierBlueprint = useMemo(() => {
    const entry = tierPlan && catalog.byBlueprintTypeID.get(tierPlan.blueprintTypeID);
    return entry ? toIndustryBlueprint(entry.blueprint) : null;
  }, [tierPlan, catalog]);

  const layout = useMaterialsLayout((state) => state.value);
  const loading = rows.some((row) => row.loading);
  const refreshing = rows.some((row) => row.refreshing);
  const [buildHereUndo, setBuildHereUndo] = useState<ReadonlyMap<string, BuildHereChoice> | null>(
    null
  );
  const recipeSources = useMemo(
    () => ({
      catalog,
      pi,
      ownedBlueprints,
      corpOwnedBlueprints: pricingInputs.corpBlueprints,
      assumedMe: pricingInputs.assumedMe,
    }),
    [catalog, pi, ownedBlueprints, pricingInputs.corpBlueprints, pricingInputs.assumedMe]
  );
  const buildableIds = useCallback(
    (typeID: number) => buildablePlanIds(members, plans, recipeSources, typeID),
    [members, plans, recipeSources]
  );
  const setBuildHere = useCallback(
    (typeID: number, build: boolean) => {
      const { next, previous } = groupBuildHerePatches(plans, buildableIds(typeID), typeID, build);
      if (next.size === 0) return;
      setBuildHereUndo(previous);
      onBuildHere(next);
    },
    [plans, buildableIds, onBuildHere]
  );
  const buildInstead = useCallback((typeID: number) => setBuildHere(typeID, true), [setBuildHere]);
  const canBuild = useCallback(
    (typeID: number) =>
      groupBuildHerePatches(plans, buildableIds(typeID), typeID, true).next.size > 0,
    [plans, buildableIds]
  );
  const failed = rows.filter((row) => row.error !== null);

  const incompleteHubs = useMemo(() => {
    const settled = new Set(members.map((member) => member.planId));
    const hubs = new Set<string>();
    for (const plan of plans) if (!settled.has(plan.id)) hubs.add(plan.hubId);
    return hubs;
  }, [members, plans]);

  const canCopy =
    !refreshing &&
    rollup.singleHub &&
    incompleteHubs.size === 0 &&
    hasShoppingList(rollup.shoppingMaterials);

  const barRef = useRef<HTMLDivElement>(null);
  useStickyClearance(barRef, 'group-bar', { enabled: narrow });

  async function handleCopy(key: string, materials: readonly MaterialCostLine[]) {
    try {
      await writeToClipboard(shoppingListText(materials, (id) => nameForType(catalog, id)));
      flashCopy({ key, status: 'copied' });
    } catch {
      flashCopy({ key, status: 'failed' });
    }
  }

  function copyStatusFor(key: string): CopyStatus | null {
    return copyState?.key === key ? copyState.status : null;
  }

  if (plans.length === 0) {
    return (
      <Panel title={group.name}>
        <EmptyState
          title={t('industry.groupEmptyTitle')}
          hint={t('industry.groupEmptyHint')}
          className="py-6"
        />
      </Panel>
    );
  }

  const groupCopyStatus = copyStatusFor(GROUP_COPY);
  const copyButton = (idleLabel: string, className?: string, short = false) => (
    <Tooltip
      content={
        refreshing
          ? t('industry.groupUpdating')
          : !canCopy
            ? t('industry.copyShoppingListNothing')
            : null
      }
    >
      <Button
        variant="primary"
        className={className}
        onClick={() => void handleCopy(GROUP_COPY, rollup.shoppingMaterials)}
        aria-disabled={!canCopy || undefined}
        aria-label={groupCopyStatus === null ? t('industry.copyShoppingList') : undefined}
      >
        {groupCopyStatus === 'copied'
          ? t(short ? 'industry.groupCopied' : 'industry.copyShoppingListDone')
          : groupCopyStatus === 'failed'
            ? t(short ? 'industry.groupCopyFailed' : 'industry.copyShoppingListFailed')
            : idleLabel}
      </Button>
    </Tooltip>
  );

  const mixedHubs = !rollup.singleHub && (
    <div className="space-y-2">
      <p role="alert" className="text-xs text-warning">
        {t('industry.groupMixedHubs', {
          hubs: rollup.hubIds.map(hubLabel).join(', '),
        })}
      </p>
      <div className="flex flex-wrap gap-2">
        {rollup.shoppingByHub.map((block) => (
          <Tooltip
            key={block.hubId}
            content={
              incompleteHubs.has(block.hubId)
                ? t('industry.copyHubShoppingListIncomplete')
                : !hasShoppingList(block.materials)
                  ? t('industry.copyHubShoppingListNothing')
                  : null
            }
          >
            <Button
              size="sm"
              onClick={() => void handleCopy(block.hubId, block.materials)}
              aria-disabled={
                refreshing ||
                incompleteHubs.has(block.hubId) ||
                !hasShoppingList(block.materials) ||
                undefined
              }
            >
              {copyStatusFor(block.hubId) === 'copied'
                ? t('industry.copyHubShoppingListDone', { hub: hubLabel(block.hubId) })
                : t('industry.copyHubShoppingList', { hub: hubLabel(block.hubId) })}
            </Button>
          </Tooltip>
        ))}
      </div>
    </div>
  );

  const breakdown = (
    <>
      <GroupBiggestLoss figures={figures} />
      {!loading && (
        <GroupCostPanel
          view={view}
          plans={plans}
          catalog={catalog}
          pi={pi}
          groupVolume={groupVolume}
        />
      )}
      <GroupSetupPanel plans={plans} onRetarget={() => setRetargeting(true)}>
        <AutoBuildControl
          maxDepth={autoBuild.maxDepth}
          scope={autoBuild.scope}
          disabled={applyingAutoBuild}
          initialStrategy={strategy}
          confirmMessage={t('industry.autoBuildConfirmGroup', {
            count: autoBuild.affectedCount,
          })}
          onApply={(options) => {
            setApplyingAutoBuild(true);
            void onAutoBuild({ ...options, depth: autoBuild.maxDepth })
              .then((changed) => {
                if (changed === undefined) return;
                setAutoBuildToast(
                  changed === 0
                    ? t('industry.autoBuildGroupNothing')
                    : t('industry.autoBuildGroupApplied', { count: changed })
                );
              })
              .finally(() => setApplyingAutoBuild(false));
          }}
        />
      </GroupSetupPanel>
    </>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1
            tabIndex={-1}
            className="truncate text-sm font-semibold tracking-widest text-text uppercase focus:outline-none"
          >
            {group.name}
          </h1>
          <span className="shrink-0 text-xs text-text-dim">
            {t('industry.groupMemberCount', { count: plans.length })}
          </span>
        </div>
      </div>

      {buildHereUndo && (
        <Toast
          instance={buildHereUndo}
          message={t('industry.groupBuildHereApplied', { count: buildHereUndo.size })}
          undo={{
            label: t('common.undo'),
            onUndo: () => {
              onBuildHere(buildHereUndo);
              setBuildHereUndo(null);
            },
          }}
          onClose={() => setBuildHereUndo(null)}
        />
      )}
      {autoBuildToast && <Toast message={autoBuildToast} onClose={() => setAutoBuildToast(null)} />}

      {failed.length > 0 && (
        <ul className="text-xs text-danger">
          {failed.map((row) => (
            <li key={row.planId}>{t('industry.compareUnresolvedFor', { plan: row.planName })}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <aside className="space-y-4 md:max-xl:columns-2 md:max-xl:gap-4 md:max-xl:space-y-0 md:max-xl:*:mb-4 md:max-xl:*:break-inside-avoid xl:col-start-2 xl:row-start-1">
          {!narrow && copyButton(t('industry.copyShoppingListShort'), 'w-full')}
          {refreshing && <p className="text-xs text-text-dim">{t('industry.groupUpdating')}</p>}
          <LiveStatus>
            {groupCopyStatus === 'copied' ? t('industry.copyShoppingListDone') : null}
          </LiveStatus>
          {copyState?.status === 'failed' && (
            <InlineError>{t('industry.copyShoppingListFailed')}</InlineError>
          )}
          {mixedHubs}
          {loading ? (
            <div className="flex justify-center py-4">
              <Spinner label={t('common.loading')} />
            </div>
          ) : (
            <GroupSummaryCard view={view} />
          )}
          {!narrow && breakdown}
        </aside>

        <div className="min-w-0 space-y-4 xl:col-start-1 xl:row-start-1">
          <GroupPlansPanel
            figures={figures}
            onOpenPlan={onOpenPlan}
            onBoughtChange={onBoughtChange}
            onChangeTier={setTierPlanId}
          />
          {craftedTypeIds.length > 0 && (
            <GroupCraftedPanel
              craftedTypeIds={craftedTypeIds}
              catalog={catalog}
              onBuyInstead={(typeID) => setBuildHere(typeID, false)}
            />
          )}
          <GroupMaterialsPanel
            group={group}
            plans={plans}
            catalog={catalog}
            pi={pi}
            ownedStockSnapshot={ownedStockSnapshot}
            rollup={rollup}
            members={members}
            onOpenPlan={onOpenPlan}
            buyRows={buyRows}
            nothingToBuy={buyRows.length === 0 && craftedTypeIds.length === 0}
            depthByType={depthByType}
            onOwnedStockChange={onOwnedStockChange}
            onOwnedStockScopeChange={onOwnedStockScopeChange}
            corpOwnedStock={corpOwnedStock}
            canBuild={canBuild}
            onBuildInstead={buildInstead}
            refreshing={refreshing}
            viewSwitch={viewSwitch}
            otherView={
              layout === 'sections' ? undefined : (
                <>
                  <p className="px-2.5 pt-2 text-xs text-text-dim">
                    {t('industry.groupBeforeOwned')}
                  </p>
                  {loading ? (
                    <Spinner label={t('common.loading')} />
                  ) : layout === 'tree' ? (
                    <GroupByProduct
                      members={members}
                      catalog={catalog}
                      canBuild={canBuild}
                      onBuildHere={setBuildHere}
                    />
                  ) : (
                    <GroupRunOrder members={members} catalog={catalog} />
                  )}
                </>
              )
            }
          />
        </div>
      </div>

      {narrow && (
        <>
          <div
            ref={barRef}
            className="sticky bottom-[var(--bottom-action-clearance)] z-30 flex items-center gap-2 rounded-xs border border-line-bright bg-panel p-2 shadow-lg"
          >
            <p className="min-w-0 flex-1 text-xs text-text-dim">
              {t(refreshing ? 'industry.groupUpdating' : 'industry.groupAsPickedShort')}
              <span
                className={cx(
                  'block text-sm font-semibold tabular-nums',
                  view.savings !== null && iskToneClass(view.savings)
                )}
              >
                {view.savings === null ? '—' : formatIskCompact(view.savings)}
              </span>
            </p>
            <Button onClick={() => setBreakdownOpen(true)}>{t('industry.groupBreakdown')}</Button>
            {rollup.singleHub && copyButton(t('industry.groupCopyList'), undefined, true)}
          </div>
          <Modal
            open={breakdownOpen}
            onClose={() => setBreakdownOpen(false)}
            title={t('industry.groupBreakdown')}
            placement="sheet"
            footer={
              rollup.singleHub
                ? copyButton(t('industry.copyShoppingListShort'), 'w-full')
                : undefined
            }
          >
            <div className="space-y-4">{breakdown}</div>
          </Modal>
        </>
      )}

      {tierPlan && tierBlueprint && (
        <GroupPlanTierPicker
          key={tierPlan.id}
          plan={tierPlan}
          blueprint={tierBlueprint}
          catalog={catalog}
          pi={pi}
          ownedBlueprints={ownedBlueprints}
          modifiers={modifiers}
          pricingInputs={pricingInputs}
          currentTier={
            figures.find((row) => row.planId === tierPlan.id)?.blueprint?.acquisitionTier ?? null
          }
          onSourcingChange={(typeID, patch) => onSourcingChange(tierPlan.id, typeID, patch)}
          onRunsChange={(runs) => onRunsChange(tierPlan.id, runs)}
          onSearchBpcSourcing={onSearchBpcSourcing}
          onClose={() => setTierPlanId(null)}
        />
      )}

      {retargeting && (
        <RetargetGroupDialog
          group={group}
          plans={plans}
          onApply={(target, planIds) => {
            onRetarget(target, planIds);
            setRetargeting(false);
          }}
          onClose={() => setRetargeting(false)}
        />
      )}
    </div>
  );
}
