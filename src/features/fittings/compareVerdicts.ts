import { firstResourceOverage } from '@/engine/fittings/skillGaps';
import type { FittingStats } from '@/engine/fittings/types';
import type { PlanEntry } from '@/engine/types';
import { formatCountdown } from '@/lib/duration';
import { fixed0 } from '@/lib/fixedFormat';
import type { Translate } from '@/lib/translate';
import type { ScheduleEntriesContext } from '@/features/skills/ships/scheduleEntries';
import { missingSkillRows } from './useMissingSkillRows';

export function fitVerdict(
  t: Translate,
  stats: FittingStats | null | undefined
): { text: string; overBudget: boolean } | null {
  if (!stats) return null;
  const overage = firstResourceOverage(stats);
  return overage
    ? {
        overBudget: true,
        text: t('fittings.compare.overBy', {
          resource: t(`fittings.list.${overage.resource}`),
          amount: fixed0(overage.amount),
        }),
      }
    : { overBudget: false, text: t('fittings.compare.fitsYes') };
}

export function canFlyVerdict(
  t: Translate,
  flies: boolean | null | undefined,
  failed: boolean
): { text: string; tone: 'good' | 'bad' | 'unknown' } | null {
  if (flies !== null && flies !== undefined) {
    return flies
      ? { text: t('fittings.compare.canFlyYes'), tone: 'good' }
      : { text: t('fittings.compare.canFlyNo'), tone: 'bad' };
  }
  return failed ? { text: t('fittings.compare.canFlyUnknown'), tone: 'unknown' } : null;
}

export function flyVerdictFromGap(missing: readonly PlanEntry[] | null | undefined) {
  return missing ? missing.length === 0 : null;
}

export function timeToFlyText(
  t: Translate,
  missing: readonly PlanEntry[] | null | undefined,
  ctx: ScheduleEntriesContext | null
): string | null {
  if (!missing) return null;
  if (missing.length === 0) return t('fittings.compare.timeToFlyNow');
  return ctx ? formatCountdown(missingSkillRows(missing, ctx).totalSeconds) : null;
}
