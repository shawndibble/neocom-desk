import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel, ValueList, ValueRow } from '@/components/ui';
import type { BuildPlanRecord } from '@/db';
import { groupCostBreakdown, type MadeMaterialKind } from '@/engine/industry/groupSummary';
import type { MaterialVolumeTotals } from '@/engine/industry/materialVolume';
import { isP0 } from '@/engine/pi/chain';
import { formatDuration } from '@/lib/duration';
import { formatIskCompact } from '@/lib/isk';
import type { PiData } from '@/sde/types';
import type { BlueprintCatalog } from './blueprintCatalog';
import { formatVolume } from './format';
import { hubLabel } from './groupHubLabel';
import type { GroupRollupView } from './groupRollupView';
import { PlanScheduleLine } from './PlanScheduleLine';
import { planJobNodes, usePlanSchedule } from './planJobSlots';
import { materialRecipe } from './recipes';

interface GroupCostPanelProps {
  view: GroupRollupView;
  plans: readonly BuildPlanRecord[];
  catalog: BlueprintCatalog;
  pi: PiData | null;
  groupVolume: MaterialVolumeTotals;
}

export function GroupCostPanel({ view, plans, catalog, pi, groupVolume }: GroupCostPanelProps) {
  const { t } = useTranslation();
  const { members, rollup, savings } = view;

  const breakdown = useMemo(() => {
    const kindOf = (typeID: number): MadeMaterialKind | null => {
      const recipe = materialRecipe(typeID, { catalog, pi, ownedBlueprints: [] });
      if (recipe) return recipe.method === 'planetary' ? 'planetary' : 'component';
      return pi && isP0(typeID, pi) ? 'planetary' : null;
    };
    const boughtCosts = new Map<number, number>();
    for (const member of members) {
      const line = member.bought ? member.shoppingMaterials[0] : undefined;
      if (line) boughtCosts.set(line.typeID, (boughtCosts.get(line.typeID) ?? 0) + line.lineCost);
    }
    return groupCostBreakdown(rollup.shoppingMaterials, kindOf, rollup.materialCost, boughtCosts);
  }, [members, rollup, catalog, pi]);

  const jobNodes = useMemo(() => {
    const byId = new Map(plans.map((p) => [p.id, p]));
    return members.flatMap((member, i) => {
      if (member.bought) return [];
      const plan = byId.get(member.planId);
      const activity = plan
        ? (catalog.byBlueprintTypeID.get(plan.blueprintTypeID)?.blueprint.activity ??
          'manufacturing')
        : 'manufacturing';
      return planJobNodes(
        {
          activity,
          seconds: member.result.seconds,
          jobRuns: member.result.jobRuns,
          materials: member.result.materials,
          blueprintTypeID: plan?.blueprintTypeID,
        },
        catalog,
        `${i}:`
      );
    });
  }, [members, plans, catalog]);
  const schedule = usePlanSchedule(plans[0]?.characterId ?? null, jobNodes);

  const lines = [
    ['industry.groupCostBlueprints', breakdown.blueprints],
    ['industry.groupCostMinerals', breakdown.minerals],
    ['industry.groupCostComponents', breakdown.components],
    ['industry.groupCostPlanetary', breakdown.planetary],
    ['industry.groupCostOther', breakdown.other],
    ['industry.groupCostBought', breakdown.bought],
    ['industry.groupCostPartJobs', breakdown.partJobs],
  ] as const;

  return (
    <Panel title={t('industry.groupCostTitle')}>
      <ValueList variant="plain" className="text-xs">
        {lines.map(
          ([key, amount]) =>
            Math.round(amount) !== 0 && (
              <ValueRow key={key} label={t(key)} value={formatIskCompact(amount)} />
            )
        )}
      </ValueList>
      <ValueList variant="plain" className="mt-1 border-t border-line pt-1 text-xs">
        <ValueRow
          label={<strong>{t('industry.groupCostMaterials')}</strong>}
          value={<strong>{formatIskCompact(rollup.materialCost)}</strong>}
        />
        <ValueRow
          label={t('industry.groupCostJobFees')}
          value={formatIskCompact(rollup.topLevelJobFees)}
        />
      </ValueList>
      <ValueList variant="plain" className="mt-1 border-t border-line pt-1 text-xs">
        <ValueRow
          label={<strong>{t('industry.groupCostTotal')}</strong>}
          value={<strong>{formatIskCompact(rollup.totalCost)}</strong>}
        />
        {rollup.buyCost !== null && (
          <ValueRow
            label={
              rollup.singleHub
                ? t('industry.groupCostBuyAt', { hub: hubLabel(rollup.hubIds[0]) })
                : t('industry.groupCostBuy')
            }
            value={formatIskCompact(rollup.buyCost)}
          />
        )}
        {savings !== null && (
          <ValueRow
            label={t('industry.groupCostDifference')}
            value={formatIskCompact(savings)}
            tone={savings < 0 ? 'danger' : 'success'}
          />
        )}
        <ValueRow label={t('industry.groupCostTime')} value={formatDuration(rollup.seconds)} />
        <ValueRow
          label={t('industry.groupCostVolume')}
          value={
            groupVolume.anyUnknown
              ? t('industry.totalVolumeAtLeast', { volume: formatVolume(groupVolume.volume) })
              : formatVolume(groupVolume.volume)
          }
        />
      </ValueList>
      {plans.length > 0 && schedule && (
        <div className="mt-2">
          <PlanScheduleLine plan={schedule} />
        </div>
      )}
    </Panel>
  );
}
