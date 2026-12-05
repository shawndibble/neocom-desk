import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import * as Icon from '@/components/ui/icons';
import { resolveRigFit, type FacilityPreset, type IndustryActivity } from '@/engine/industry/types';
import type { BuildPlanRecord } from '@/db';
import type { TradeHub } from '@/market/hubs';
import { cx } from '@/lib/cx';
import { buildLocationText, materialPriceText, reactionLocationText } from './planSetupSummary';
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
  invention?: InventionSetupFacts;
}

export interface InventionSetupFacts {
  copyFrom: string;
  copyFromWarn: boolean;
  feeds: ReactNode;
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
  invention,
}: PlanSetupFactsProps) {
  const { t } = useTranslation();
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
      {invention &&
        fact(t('industry.inventionPage.copyFrom'), invention.copyFrom, invention.copyFromWarn)}
      {!invention && activity === 'manufacturing' && lacksBlueprintRow && (
        <>
          {fact(t('industry.setupChipMe'), `${resolvedMe}%`)}
          {fact(t('industry.setupChipTe'), `${resolvedTe}%`)}
        </>
      )}
      {fact(
        invention ? t('industry.inventionPage.inventAt') : t('industry.buildLocation'),
        buildLocationText({ plan, facilityPreset, buildSystemName, buildLocationName, hub }, t)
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
          reactionLocationText(plan, reactionBuildSystemName, reactionBuildLocationName, t),
          reactionsInHighsec
        )}
      {fact(t('industry.tradeHub'), hub.systemName)}
      {fact(t('industry.materialPriceBasis'), materialPriceText(plan, t))}
      {invention?.feeds && (
        <div className="flex min-w-0 items-baseline gap-1.5">
          <dt className="text-text-dim">{t('industry.inventionPage.feeds')}</dt>
          <dd className="text-text">{invention.feeds}</dd>
        </div>
      )}
    </dl>
  );
}
