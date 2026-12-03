import type { BuildPlanRecord } from '@/db';
import { FACILITY_PRESETS, type FacilityPreset } from '@/engine/industry/types';
import { DEFAULT_PRICE_PERCENT } from '@/features/market/pricePercent';
import type { Translate } from '@/lib/translate';
import type { TradeHub } from '@/market/hubs';
import { materialPriceBasisOf, materialPricePctOf } from './priceBasis';

export interface BuildLocationSummary {
  plan: BuildPlanRecord;
  facilityPreset: FacilityPreset;
  buildSystemName: string | null;
  buildLocationName: string | null;
  hub: TradeHub;
}

export function buildLocationText(
  { plan, facilityPreset, buildSystemName, buildLocationName, hub }: BuildLocationSummary,
  t: Translate
): string {
  return (
    buildLocationName ??
    `${facilityPreset.name} · ${buildSystemName ?? hub.systemName} · ${t(`industry.${plan.security}`)}`
  );
}

export function reactionLocationText(
  plan: BuildPlanRecord,
  reactionBuildSystemName: string | null,
  reactionBuildLocationName: string | null,
  t: Translate
): string {
  if (reactionBuildSystemName === null) return t('industry.reactionLocationEntryNotSet');
  return (
    reactionBuildLocationName ??
    `${FACILITY_PRESETS[plan.reactionFacility ?? 'athanor'].name} · ${reactionBuildSystemName} · ${t(`industry.${plan.reactionSecurity ?? 'highsec'}`)}`
  );
}

export function materialPriceText(plan: BuildPlanRecord, t: Translate): string {
  const basis =
    materialPriceBasisOf(plan.materialPriceBasis) === 'buy'
      ? t('industry.materialPriceBasisBuy')
      : t('industry.materialPriceBasisSell');
  const pct = materialPricePctOf(plan.materialPricePct);
  return pct === DEFAULT_PRICE_PERCENT ? basis : t('industry.materialPricePctFact', { basis, pct });
}
