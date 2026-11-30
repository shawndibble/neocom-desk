import { DAY_MS } from '@/lib/age';
import { formatDateOnly } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import type { ChartTipWhen } from '../charts/types';

const TIP = 'widgetCharts.common.tip';

export type TipUnit = 'day' | 'week' | 'hour';

export function rollingTitles(t: Translate, unit: TipUnit, count: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const age = count - 1 - i;
    return age === 0 ? t(`${TIP}.${unit}.now`) : t(`${TIP}.${unit}.ago`, { count: age });
  });
}

const BUCKET_MS = { day: DAY_MS, week: 7 * DAY_MS } as const;

export function rollingTips(
  t: Translate,
  unit: 'day' | 'week',
  count: number,
  nowMs: number
): { title: string; when: ChartTipWhen }[] {
  return rollingTitles(t, unit, count).map((title, i) => {
    const atMs = nowMs - (count - 1 - i) * BUCKET_MS[unit];
    return { title, when: { fromMs: atMs - BUCKET_MS[unit], atMs } };
  });
}

export function dayTitle(isoDay: string): string {
  return formatDateOnly(new Date(`${isoDay}T00:00:00Z`), 'UTC');
}

export function signTone(value: number): 'good' | 'bad' | undefined {
  return value > 0 ? 'good' : value < 0 ? 'bad' : undefined;
}
