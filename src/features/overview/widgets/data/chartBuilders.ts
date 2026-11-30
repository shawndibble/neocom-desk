import type { DeadlineSeverity } from '@/engine/character/severity';
import type { SkillQueueEntry } from '@/esi/endpoints';
import type {
  AreaChartModel,
  BulletChartModel,
  BulletRow,
  ChartColor,
  HBarRow,
  HBarsChartModel,
  StackChartModel,
} from '../charts/types';
import { sharesOfMax } from '../charts/geometry';
import { joinNotes } from './builderKit';
import { dayTitle } from './chartTips';
import type { Translate } from '@/lib/translate';

const K = 'widgetCharts.common';

export function severityColor(severity: DeadlineSeverity): ChartColor {
  return severity === 'warning' || severity === 'critical' ? 'warning' : 'accent';
}

export interface HBarInput {
  key: string;
  label: string;
  value: number;
  text: string;
  color?: ChartColor;
  share?: number;
  cells?: string[];
  to?: string;
}

export const richRowText = (row: { label: string; text: string; cells?: readonly string[] }) =>
  [row.label, row.text, ...(row.cells ?? [])].join(' ');

export function hbarsFromRows(
  t: Translate,
  rows: readonly HBarInput[],
  note: string
): HBarsChartModel | null {
  if (rows.length === 0) return null;
  const relative = sharesOfMax(rows.map((row) => row.value));
  const out: HBarRow[] = rows.map((row, i) => ({
    key: row.key,
    label: row.label,
    share: row.share ?? relative[i]!,
    text: row.text,
    color: row.color,
    ...(row.cells && { cells: row.cells }),
    ...(row.to !== undefined && { to: row.to }),
  }));
  return {
    kind: 'hbars',
    rows: out,
    note,
    summary: t(`${K}.listSummary`, {
      note,
      items: rows.map(richRowText).join(', '),
    }),
  };
}

export const RATIO_HEADROOM = 0.9;
export const MAX_RATIO = 2;

export type RatioRow = Omit<BulletRow, 'max' | 'target'>;

export function ratioBullets(
  t: Translate,
  { rows, listed, noteKey }: { rows: readonly RatioRow[]; listed: number; noteKey: string }
): Omit<BulletChartModel, 'summary'> {
  const max = Math.min(MAX_RATIO, Math.max(1, ...rows.map((row) => row.value))) / RATIO_HEADROOM;
  return {
    kind: 'bullet',
    rows: rows.map((row) => ({ ...row, target: 1, max })),
    note: joinNotes(
      t(noteKey),
      listed > rows.length && t(`${K}.moreInTable`, { shown: rows.length, count: listed })
    ),
  };
}

export interface DailySeries {
  days: readonly string[];
  values: readonly number[];
}

function changeRow(t: Translate, delta: number, format: (value: number) => string) {
  return {
    label: t(`${K}.tip.vsPrevious`),
    value: `${delta < 0 ? '−' : '+'}${format(Math.abs(delta))}`,
    ...(delta !== 0 && { tone: delta > 0 ? ('good' as const) : ('bad' as const) }),
  };
}

export function dailyArea(
  t: Translate,
  { days, values }: DailySeries,
  shape: {
    format: (value: number) => string;
    tipLabel: string;
    summary: (low: number, high: number) => string;
    note?: string;
  }
): AreaChartModel | null {
  if (values.length < 2) return null;
  const { format } = shape;
  const low = Math.min(...values);
  const high = Math.max(...values);
  return {
    kind: 'area',
    values: [...values],
    low: t(`${K}.low`, { value: format(low) }),
    high: t(`${K}.high`, { value: format(high) }),
    rangeLabel: t(`${K}.span`, { count: values.length }),
    tips: values.map((value, i) => ({
      title: dayTitle(days[i] ?? ''),
      rows: [
        { label: shape.tipLabel, value: format(value) },
        ...(i > 0 ? [changeRow(t, value - values[i - 1]!, format)] : []),
      ],
    })),
    ...(shape.note && { note: shape.note }),
    summary: shape.summary(low, high),
  };
}

export function walletArea(
  t: Translate,
  series: DailySeries,
  format: (value: number) => string
): AreaChartModel | null {
  const { values } = series;
  return dailyArea(t, series, {
    format,
    tipLabel: t(`${K}.tip.balance`),
    summary: (low, high) =>
      t(`${K}.wallet.summary`, {
        from: format(values[0]!),
        to: format(values[values.length - 1]!),
        days: values.length,
        low: format(low),
        high: format(high),
      }),
  });
}

export interface QueueSegment {
  entry: SkillQueueEntry;
  seconds: number;
}

export function queueSegments(entries: readonly SkillQueueEntry[], now: number): QueueSegment[] {
  const out: QueueSegment[] = [];
  let previousFinish: number | null = null;
  for (const entry of entries) {
    const finish = entry.finish_date ? Date.parse(entry.finish_date) : null;
    if (finish === null || Number.isNaN(finish) || finish <= now) continue;
    const declaredStart = entry.start_date ? Date.parse(entry.start_date) : null;
    const start = Math.max(
      now,
      declaredStart !== null && !Number.isNaN(declaredStart)
        ? declaredStart
        : (previousFinish ?? now)
    );
    out.push({ entry, seconds: Math.max(0, finish - start) / 1000 });
    previousFinish = finish;
  }
  return out;
}

export interface QueueStackInput {
  key: string;
  label: string;
  seconds: number;
}

export function queueStack(
  t: Translate,
  items: readonly QueueStackInput[],
  format: (seconds: number) => string
): StackChartModel | null {
  if (items.length === 0) return null;
  const total = items.reduce((sum, item) => sum + item.seconds, 0);
  const note = t(`${K}.training.note`, { duration: format(total) });
  return {
    kind: 'stack',
    parts: items.map((item, i) => ({
      key: item.key,
      label: item.label,
      value: item.seconds,
      text: format(item.seconds),
      color: i === 0 ? 'accent' : i === 1 ? 's1' : 'neutral',
      unlabelled: i >= 2 || undefined,
    })),
    note,
    summary: t(`${K}.listSummary`, {
      note,
      items: items.map((item) => `${item.label} ${format(item.seconds)}`).join(', '),
    }),
  };
}
