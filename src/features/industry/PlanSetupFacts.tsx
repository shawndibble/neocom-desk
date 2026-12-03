import { useTranslation } from 'react-i18next';
import * as Icon from '@/components/ui/icons';
import {
  FACILITY_PRESETS,
  resolveRigFit,
  type FacilityPreset,
  type IndustryActivity,
} from '@/engine/industry/types';
import type { BuildPlanRecord } from '@/db';
import type { TradeHub } from '@/market/hubs';
import { cx } from '@/lib/cx';
import { originalSpreadJobsOf } from '@/engine/industry/blueprintAcquisition';
import { DEFAULT_PRICE_PERCENT } from '@/features/market/pricePercent';
import { materialPriceBasisOf, materialPricePctOf } from './priceBasis';
import { rigFitSummaryLabel } from './rigFitLabels';

interface PlanSetupFactsProps {
  plan: BuildPlanRecord;
  activity: IndustryActivity;
  hub: TradeHub;
  facilityPreset: FacilityPreset;
  buildSystemName: string | null;
  buildLocationName: string | null;
  includeReactions: boolean;
  reactionBuildSystemName: string | null;
  reactionBuildLocationName: string | null;
  reactionsInHighsec: boolean;
  resolvedMe: number;
  resolvedTe: number;
  lacksBlueprintRow: boolean;
}

export function PlanSetupFacts({
  plan,
  activity,
  hub,
  facilityPreset,
  buildSystemName,
  buildLocationName,
  includeReactions,
  reactionBuildSystemName,
  reactionBuildLocationName,
  reactionsInHighsec,
  resolvedMe,
  resolvedTe,
  lacksBlueprintRow,
}: PlanSetupFactsProps) {
  const { t } = useTranslation();
  const basisLabel =
    materialPriceBasisOf(plan.materialPriceBasis) === 'buy'
      ? t('industry.materialPriceBasisBuy')
      : t('industry.materialPriceBasisSell');
  const pct = materialPricePctOf(plan.materialPricePct);
  const materialPriceFact =
    pct === DEFAULT_PRICE_PERCENT
      ? basisLabel
      : t('industry.materialPricePctFact', { basis: basisLabel, pct });
  const spreadJobs = originalSpreadJobsOf(plan.originalSpreadJobs);
  const fact = (label: string, value: string, warn = false) => (
    <div key={label} className="flex min-w-0 items-baseline gap-1.5">
      <dt className="text-text-dim">{label}</dt>
      <dd className={cx('tabular-nums', warn ? 'text-warning' : 'text-text')}>
        {warn && <Icon.Warn size={Icon.ICON_SIZE.sm} aria-hidden="true" className="mr-1 inline" />}
        {value}
      </dd>
    </div>
  );
  return (
    <dl className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-xs">
      {activity === 'manufacturing' && lacksBlueprintRow && (
        <>
          {fact(t('industry.setupChipMe'), `${resolvedMe}%`)}
          {fact(t('industry.setupChipTe'), `${resolvedTe}%`)}
        </>
      )}
      {fact(
        t('industry.buildLocation'),
        buildLocationName ??
          `${facilityPreset.name} · ${buildSystemName ?? hub.systemName} · ${t(`industry.${plan.security}`)}`
      )}
      {facilityPreset.structure && (
        <>
          {fact(t('industry.setupChipRig'), rigFitSummaryLabel(resolveRigFit(plan), t))}
          {fact(t('industry.setupChipTax'), `${plan.facilityTaxPct ?? 0}%`)}
        </>
      )}
      {includeReactions &&
        activity !== 'reaction' &&
        fact(
          t('industry.reactionLocation'),
          reactionBuildSystemName === null
            ? t('industry.reactionLocationEntryNotSet')
            : (reactionBuildLocationName ??
                `${FACILITY_PRESETS[plan.reactionFacility ?? 'athanor'].name} · ${reactionBuildSystemName} · ${t(`industry.${plan.reactionSecurity ?? 'highsec'}`)}`),
          reactionsInHighsec
        )}
      {fact(t('industry.tradeHub'), hub.systemName)}
      {fact(t('industry.materialPriceBasis'), materialPriceFact)}
      {spreadJobs !== undefined &&
        fact(
          t('industry.originalSpreadJobsFact'),
          t('industry.originalSpreadJobsValue', { count: spreadJobs })
        )}
    </dl>
  );
}
