import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import type { BuildPlanRecord } from '@/db';
import { DataGate } from '@/components/DataGate';
import { Spinner, TabPanel } from '@/components/ui';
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
  withGroupPlanBought,
  withGroupOwnedStockScope,
} from '@/features/industry/buildGroups';
import type { BuildHereChoice } from '@/features/industry/groupBuildHere';
import { retargetBuildGroup } from '@/features/industry/buildGroupActions';
import {
  applyBuildPlanChange,
  loadManufacturingPlans,
  patchBuildPlans,
} from '@/features/industry/buildPlanStore';
import { bpcSourcingHref } from '@/features/bpcContracts/bpcSourcingUrl';
import { BuildGroupPanel } from '@/features/industry/BuildGroupPanel';
import { applyGroupAutoBuild } from '@/features/industry/autoBuildGroup';
import { loadBpcContractRows } from '@/features/industry/buildPlanPricingInputs';
import type { BuildStrategy } from '@/engine/industry/autoMakeOrBuy';
import type { OwnedStockScope } from '@/engine/industry/types';
import { ItemActionsProvider } from '@/features/market/ItemActionsProvider';
import { usePageItemActions } from '@/features/market/usePageItemActions';
import { useDocumentTitleName } from '@/app/documentTitleName';

const NO_PLANS: BuildPlanRecord[] = [];

export function IndustryGroupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { groupId } = useParams<{ groupId: string }>();
  const workspace = useIndustryWorkspace();
  const {
    activeCharacterId,
    visitor,
    noActiveCharacter,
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

  const itemActions = usePageItemActions({ activeCharacterId: visitor ? null : activeCharacterId });

  const plansQuery = useLiveQuery(async () => {
    if (groupId === undefined) return undefined;
    return (await loadManufacturingPlans(activeCharacterId)).filter(
      (p) => p.buildGroupId === groupId
    );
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
    if (groupId === undefined) return;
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
    if (groupId === undefined || !catalog) return 0;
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
      return picked ? { buildHere: [...picked], buildStrategy: options.strategy } : null;
    });
    return picks.size;
  }

  async function handleGroupBoughtChange(planId: string, bought: boolean) {
    if (groupId === undefined) return;
    await workspace.setBuildGroups(
      withGroupPlanBought(workspace.buildGroups, activeCharacterId, groupId, planId, bought)
    );
  }

  async function handleGroupBuildHere(changes: ReadonlyMap<string, BuildHereChoice>) {
    await patchBuildPlans([...changes.keys()], (p) => changes.get(p.id) ?? null);
  }

  async function handleGroupOwnedStockChange(ownedStock: Record<number, number>) {
    if (groupId === undefined) return;
    await workspace.setBuildGroups(
      withGroupOwnedStock(workspace.buildGroups, activeCharacterId, groupId, ownedStock)
    );
  }

  async function handleGroupOwnedStockScopeChange(scope: OwnedStockScope | undefined) {
    if (groupId === undefined) return;
    await workspace.setBuildGroups(
      withGroupOwnedStockScope(workspace.buildGroups, activeCharacterId, groupId, scope)
    );
  }

  if (noActiveCharacter) return <Navigate to="/characters" replace />;

  if (!workspace.hydrated || !workspace.buildGroupsHydrated || plansQuery === undefined) {
    return <Spinner block="page" label={t('common.loading')} />;
  }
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
          visitor={visitor}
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
                corpOwnedStock={workspace.corpOwnedStock}
                onBuildHere={(changes) => void handleGroupBuildHere(changes)}
                onSourcingChange={(planId, typeID, patch) =>
                  void applyBuildPlanChange(planId, {
                    kind: 'sourcing',
                    edits: [{ typeID, patch }],
                  })
                }
                onRunsChange={(planId, runs) =>
                  void applyBuildPlanChange(planId, { kind: 'edit', patch: { runs } })
                }
                onSearchBpcSourcing={(typeId) => navigate(bpcSourcingHref(typeId))}
                onBoughtChange={(planId, bought) => void handleGroupBoughtChange(planId, bought)}
                onOwnedStockChange={(ownedStock) => void handleGroupOwnedStockChange(ownedStock)}
                onOwnedStockScopeChange={(scope) => void handleGroupOwnedStockScopeChange(scope)}
              />
            )}
          </DataGate>
        </TabPanel>
      </div>
    </ItemActionsProvider>
  );
}
