import { isManufacturingPlan } from '@/features/industry/inventionPlan';
import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type BuildPlanRecord } from '@/db';
import { DataGate } from '@/components/DataGate';
import { Spinner, TabPanel, Toast } from '@/components/ui';
import { useIndustryWorkspace } from '@/features/industry/useIndustryWorkspace';
import { useAccountSkillLevels } from '@/features/skills/useAccountSkillLevels';
import { IndustryHeader } from '@/features/industry/IndustryHeader';
import {
  INDUSTRY_TABS_ID,
  industryTabHref,
  type IndustryTab,
} from '@/features/industry/industryTabs';
import {
  buildGroupsFor,
  withGroupAutoBuildDefault,
  withGroupOwnedStock,
  withGroupOwnedStockScope,
} from '@/features/industry/buildGroups';
import { retargetBuildGroup } from '@/features/industry/buildGroupActions';
import { patchBuildPlans } from '@/features/industry/buildPlanStore';
import { BuildGroupPanel } from '@/features/industry/BuildGroupPanel';
import { applyGroupAutoBuild } from '@/features/industry/autoBuildGroup';
import { loadBpcContractRows } from '@/features/industry/buildPlanPricingInputs';
import type { BuildStrategy } from '@/engine/industry/autoMakeOrBuy';
import type { OwnedStockScope } from '@/engine/industry/types';
import { ItemActionsProvider } from '@/features/market/ItemActionsProvider';
import { usePageItemActions } from '@/features/market/usePageItemActions';
import { useDocumentTitleName } from '@/app/documentTitleName';
import type { BlueprintPasteNoticeState } from '@/lib/shortcuts';

const NO_PLANS: BuildPlanRecord[] = [];

export function IndustryGroupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { groupId } = useParams<{ groupId: string }>();
  const workspace = useIndustryWorkspace();
  const {
    activeCharacterId,
    catalog,
    catalogFailed,
    retryCatalog,
    pi,
    ownedBlueprints,
    pricingInputs,
    modifiers,
    ownedStockSnapshot,
    blueprintsNeedsReauth,
  } = workspace;

  const itemActions = usePageItemActions({ activeCharacterId });

  const [pasteNote, setPasteNote] = useState<string | null>(() => {
    const notice = (location.state as Partial<BlueprintPasteNoticeState> | null)
      ?.blueprintPasteNotice;
    if (!notice) return null;
    const parts = [
      t(notice.reused ? 'industry.blueprintPasteReused' : 'industry.blueprintPasteCreated'),
    ];
    if (notice.skipped > 0)
      parts.push(t('industry.blueprintPasteSkipped', { count: notice.skipped }));
    return parts.join(' ');
  });

  const plansQuery = useLiveQuery(async () => {
    if (activeCharacterId === null || groupId === undefined) return undefined;
    return db.buildPlans
      .where('characterId')
      .equals(activeCharacterId)
      .filter((p) => p.buildGroupId === groupId && isManufacturingPlan(p))
      .toArray();
  }, [activeCharacterId, groupId]);
  const plans = plansQuery ?? NO_PLANS;
  useDocumentTitleName(
    activeCharacterId === null
      ? null
      : buildGroupsFor(workspace.buildGroups, activeCharacterId).find((g) => g.id === groupId)?.name
  );

  async function handleRetargetGroup(
    target: Parameters<typeof retargetBuildGroup>[1],
    planIds: readonly string[]
  ) {
    if (activeCharacterId === null || groupId === undefined) return;
    await retargetBuildGroup(groupId, target, planIds, {
      characterId: activeCharacterId,
      buildGroups: workspace.buildGroups,
      setBuildGroups: workspace.setBuildGroups,
    });
  }

  const accountSkills = useAccountSkillLevels([...ownedStockSnapshot.characterNames.keys()]);

  async function handleAutoBuildGroup(options: {
    strategy: BuildStrategy;
    depth: number;
  }): Promise<number> {
    if (activeCharacterId === null || groupId === undefined || !catalog) return 0;
    await workspace.setBuildGroups(
      withGroupAutoBuildDefault(workspace.buildGroups, activeCharacterId, groupId, {
        strategy: options.strategy,
      })
    );
    const bpcRows = (await loadBpcContractRows()) ?? [];
    const picks = await applyGroupAutoBuild(
      plans,
      catalog,
      pi,
      ownedBlueprints,
      modifiers,
      pricingInputs.assumedMe,
      options,
      pricingInputs.corpBlueprints,
      bpcRows,
      pricingInputs.communityRows,
      accountSkills,
      pricingInputs.standings
    );
    if (picks.size === 0) return 0;
    await patchBuildPlans([...picks.keys()], (p) => {
      const picked = picks.get(p.id);
      return picked ? { buildHere: [...picked] } : null;
    });
    return picks.size;
  }

  async function handleGroupOwnedStockChange(ownedStock: Record<number, number>) {
    if (activeCharacterId === null || groupId === undefined) return;
    await workspace.setBuildGroups(
      withGroupOwnedStock(workspace.buildGroups, activeCharacterId, groupId, ownedStock)
    );
  }

  async function handleGroupOwnedStockScopeChange(scope: OwnedStockScope | undefined) {
    if (activeCharacterId === null || groupId === undefined) return;
    await workspace.setBuildGroups(
      withGroupOwnedStockScope(workspace.buildGroups, activeCharacterId, groupId, scope)
    );
  }

  if (!workspace.hydrated || !workspace.buildGroupsHydrated || plansQuery === undefined) {
    return <Spinner block="page" label={t('common.loading')} />;
  }
  if (activeCharacterId === null) return <Navigate to="/characters" replace />;
  if (groupId === undefined) return <Navigate to={industryTabHref('plans')} replace />;

  const group = buildGroupsFor(workspace.buildGroups, activeCharacterId).find(
    (g) => g.id === groupId
  );
  if (!group) return <Navigate to={industryTabHref('plans')} replace />;

  return (
    <ItemActionsProvider page={itemActions}>
      <div className="mx-auto max-w-page space-y-4">
        <IndustryHeader
          activeCharacterId={activeCharacterId}
          activeTab="plans"
          onTabChange={(id) => navigate(industryTabHref(id as IndustryTab))}
          tabsActivation="manual"
          blueprintsNeedsReauth={blueprintsNeedsReauth}
        />

        <TabPanel tabsId={INDUSTRY_TABS_ID} tabId="plans" className="space-y-4">
          <DataGate
            status={catalogFailed ? 'failed' : !catalog ? 'busy' : 'ok'}
            title={t('industry.catalogUnavailable')}
            hint={
              ownedBlueprints.length > 0 ? t('industry.catalogUnavailableOwnedHint') : undefined
            }
            onRetry={retryCatalog}
            resetKey={activeCharacterId}
          >
            {catalog && (
              <BuildGroupPanel
                key={group.id}
                group={group}
                plans={plans}
                catalog={catalog}
                pi={pi}
                ownedBlueprints={ownedBlueprints}
                modifiers={modifiers}
                pricingInputs={pricingInputs}
                ownedStockSnapshot={ownedStockSnapshot}
                onOpenPlan={(planId) => navigate(`/industry/plans/${planId}`)}
                onRetarget={(target, planIds) => void handleRetargetGroup(target, planIds)}
                onAutoBuild={(options) => handleAutoBuildGroup(options)}
                onOwnedStockChange={(ownedStock) => void handleGroupOwnedStockChange(ownedStock)}
                onOwnedStockScopeChange={(scope) => void handleGroupOwnedStockScopeChange(scope)}
              />
            )}
          </DataGate>
        </TabPanel>
      </div>
      {pasteNote && (
        <Toast message={pasteNote} durationMs={12000} onClose={() => setPasteNote(null)} />
      )}
    </ItemActionsProvider>
  );
}
