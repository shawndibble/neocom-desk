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
  const fact = (label: string, value: string, warn = false) => (
    <SetupFact key={label} label={label} warn={warn}>
      {value}
    </SetupFact>
  );
  return (
    <SetupFactList>
      {activity === 'manufacturing' && lacksBlueprintRow && (
        <>
          {fact(t('industry.setupChipMe'), `${resolvedMe}%`)}
          {fact(t('industry.setupChipTe'), `${resolvedTe}%`)}
        </>
      )}
      {fact(
        t('industry.buildLocation'),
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
    </SetupFactList>
  );
}

export function SetupFactList({ children }: { children: ReactNode }) {
  return <dl className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-xs">{children}</dl>;
}

export function SetupFact({
  label,
  warn = false,
  children,
}: {
  label: string;
  warn?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-baseline gap-1.5">
      <dt className="text-text-dim">{label}</dt>
      <dd className={cx('tabular-nums', warn ? 'text-warning' : 'text-text')}>
        {warn && <Icon.Warn size={Icon.ICON_SIZE.sm} aria-hidden="true" className="mr-1 inline" />}
        {children}
      </dd>
    </div>
  );
}
