import type { PlacedSpan } from '@/engine/timeline';
import { spanProgress } from '@/engine/timeline';
import { shownSecurity } from '@/engine/securityStatus';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { formatCountdown } from '@/lib/duration';
import { fixed1 } from '@/lib/fixedFormat';
import { formatCount } from '@/lib/formatCount';
import { formatDateWithYear } from '@/lib/formatDateTick';
import { formatIskCompact, formatIskCompactSigned } from '@/lib/isk';
import { formatLocalDate } from '@/lib/localDate';
import { formatFullTimestamp, formatTimeOfDay, formatWeekday } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import { shareText } from '../data/cellKit';
import type {
  CalendarHeatmapChartModel,
  ChartTip,
  ChartTipRow,
  ChartTipWhen,
  PunchcardChartModel,
  RingChartModel,
  RouteChartModel,
  TreemapTile,
  WaterfallChartModel,
} from './types';

export type TipZone = 'UTC' | undefined;

const seconds = (ms: number) => ms / 1000;

const toneOf = (value: number): 'good' | 'bad' | undefined =>
  value > 0 ? 'good' : value < 0 ? 'bad' : undefined;

const localIsUtc = (date: Date, localZone: string | undefined) =>
  localZone === 'UTC' || (localZone === undefined && date.getTimezoneOffset() === 0);

export function tipClock(
  ms: number,
  timeZone: TipZone,
  t: Translate,
  localZone?: string
): { value: string; sub?: string } {
  const date = new Date(ms);
  const eve = t('widgetCharts.common.tip.eve', { time: formatFullTimestamp(date, 'UTC') });
  const local = t('widgetCharts.common.tip.local', { time: formatFullTimestamp(date, localZone) });
  const first = timeZone === 'UTC' ? eve : local;
  if (localIsUtc(date, localZone)) return { value: first };
  return { value: first, sub: timeZone === 'UTC' ? local : eve };
}

export function whenRows(
  when: ChartTipWhen,
  timeZone: TipZone,
  t: Translate,
  localZone?: string
): ChartTipRow[] {
  const at = tipClock(when.atMs, timeZone, t, localZone);
  if (when.fromMs === undefined) return [{ label: t('widgetCharts.common.tip.when'), ...at }];
  return [
    { label: t('widgetCharts.common.tip.start'), ...tipClock(when.fromMs, timeZone, t, localZone) },
    { label: t('widgetCharts.common.tip.end'), ...at },
  ];
}

const countdown = (ms: number) => formatCountdown(seconds(ms));

function barRows(startMs: number, atMs: number, nowMs: number, t: Translate): ChartTipRow[] {
  const rows: ChartTipRow[] = [
    { label: t('widgetCharts.common.tip.duration'), value: countdown(atMs - startMs) },
  ];
  if (nowMs < startMs)
    return [
      ...rows,
      { label: t('widgetCharts.common.tip.startsIn'), value: countdown(startMs - nowMs) },
    ];
  if (nowMs >= atMs) {
    return [
      ...rows,
      {
        label: t('widgetCharts.common.tip.ended'),
        value: t('widgetCharts.common.tip.ago', { time: countdown(nowMs - atMs) }),
      },
    ];
  }
  const done = spanProgress({ startMs, atMs }, nowMs).fraction;
  return [
    ...rows,
    { label: t('widgetCharts.common.tip.done'), value: `${Math.floor(done * 100)}%` },
    { label: t('widgetCharts.common.tip.remaining'), value: countdown(atMs - nowMs) },
  ];
}

function momentRows(atMs: number, nowMs: number, t: Translate): ChartTipRow[] {
  return atMs > nowMs
    ? [{ label: t('widgetCharts.common.tip.in'), value: countdown(atMs - nowMs) }]
    : [
        {
          label: t('widgetCharts.common.tip.passed'),
          value: t('widgetCharts.common.tip.ago', { time: countdown(nowMs - atMs) }),
        },
      ];
}

export interface TimelinePlace {
  lane: string;
  notes: readonly string[];
  swatch: string;
}

export function timelineTip(
  mark: Pick<PlacedSpan, 'label' | 'atMs' | 'startMs'>,
  place: TimelinePlace,
  nowMs: number,
  t: Translate
): ChartTip {
  const bar = mark.startMs !== undefined && mark.startMs < mark.atMs;
  return {
    title: mark.label,
    caption: [place.lane, ...place.notes].filter(Boolean).join(' · '),
    swatch: place.swatch,
    when: bar ? { fromMs: mark.startMs, atMs: mark.atMs } : { atMs: mark.atMs },
    rows: bar ? barRows(mark.startMs!, mark.atMs, nowMs, t) : momentRows(mark.atMs, nowMs, t),
  };
}

export function spanTip(
  row: { label: string; startMs: number; endMs: number; text: string },
  swatch: string,
  nowMs: number,
  t: Translate
): ChartTip {
  return {
    title: row.label,
    swatch,
    when: { fromMs: row.startMs, atMs: row.endMs },
    rows: barRows(row.startMs, row.endMs, nowMs, t),
    footer: row.text,
  };
}

export function treemapTip(
  tile: TreemapTile,
  total: number,
  swatch: string,
  t: Translate
): ChartTip {
  return {
    title: tile.label,
    swatch,
    rows: [
      { label: t('widgetCharts.common.tip.value'), value: tile.text },
      { label: t('widgetCharts.common.tip.share'), value: shareText(tile.value, total) },
    ],
  };
}

export function calendarTip(
  day: { dayMs: number; value: number },
  scale: CalendarHeatmapChartModel['scale'],
  t: Translate
): ChartTip {
  const diverging = scale.kind === 'diverging';
  return {
    title: `${formatWeekday(new Date(day.dayMs))}, ${formatDateWithYear(formatLocalDate(new Date(day.dayMs)))}`,
    caption: t('widgetCharts.common.tip.eveDay'),
    rows: [
      diverging
        ? {
            label: t('widgetCharts.common.tip.net'),
            value: formatIskCompactSigned(day.value),
            tone: toneOf(day.value),
          }
        : { label: t('widgetCharts.common.tip.total'), value: formatCount(day.value) },
    ],
  };
}

const startOfUtcWeek = (nowMs: number) => {
  const day = Math.floor(nowMs / DAY_MS) * DAY_MS;
  return day - ((new Date(day).getUTCDay() + 6) % 7) * DAY_MS;
};

function slotText(fromMs: number, timeZone: string | undefined, t: Translate): string {
  const from = new Date(fromMs);
  return t('widgetCharts.common.tip.slot', {
    day: formatWeekday(from, timeZone),
    from: formatTimeOfDay(from, timeZone),
    to: formatTimeOfDay(new Date(fromMs + HOUR_MS), timeZone),
  });
}

export function punchcardTip(
  values: PunchcardChartModel['values'],
  row: number,
  hour: number,
  timeZone: TipZone,
  nowMs: number,
  t: Translate,
  localZone?: string
): ChartTip {
  const count = values[row]?.[hour] ?? 0;
  const week = values.flat().reduce((sum, v) => sum + v, 0);
  const slotMs = startOfUtcWeek(nowMs) + row * DAY_MS + hour * HOUR_MS;
  const eve = t('widgetCharts.common.tip.eve', { time: slotText(slotMs, 'UTC', t) });
  const local = t('widgetCharts.common.tip.local', { time: slotText(slotMs, localZone, t) });
  const other: ChartTipRow[] = localIsUtc(new Date(slotMs), localZone)
    ? []
    : [
        timeZone === 'UTC'
          ? { label: t('widgetCharts.common.tip.localTime'), value: local }
          : { label: t('widgetCharts.common.tip.eveTime'), value: eve },
      ];
  return {
    title: timeZone === 'UTC' || other.length === 0 ? eve : local,
    rows: [
      ...other,
      { label: t('widgetCharts.common.tip.count'), value: formatCount(count) },
      { label: t('widgetCharts.common.tip.shareOfWeek'), value: shareText(count, week) },
    ],
  };
}

function runningTotals(model: WaterfallChartModel): number[] {
  let running = model.start?.value ?? 0;
  return model.steps.map((step) => (running += step.delta));
}

export function waterfallTips(model: WaterfallChartModel, t: Translate): ChartTip[] {
  const running = runningTotals(model);
  const bridged = model.start !== undefined;
  const total = (value: number) =>
    bridged ? formatIskCompact(value) : formatIskCompactSigned(value);
  const start = model.start
    ? [
        {
          title: model.start.label,
          rows: [{ label: t('widgetCharts.common.tip.balance'), value: model.start.text }],
        },
      ]
    : [];
  const steps = model.steps.map((step, i) => ({
    title: step.label,
    rows: [
      { label: t('widgetCharts.common.tip.change'), value: step.text, tone: toneOf(step.delta) },
      { label: t('widgetCharts.common.tip.runningTotal'), value: total(running[i]!) },
    ],
  }));
  const endRows: ChartTipRow[] = [
    {
      label: bridged ? t('widgetCharts.common.tip.balance') : t('widgetCharts.common.tip.net'),
      value: model.end.text,
    },
  ];
  if (model.start) {
    const change = model.end.value - model.start.value;
    endRows.push({
      label: t('widgetCharts.common.tip.vsStart'),
      value: formatIskCompactSigned(change),
      tone: toneOf(change),
    });
  }
  return [...start, ...steps, { title: model.end.label, rows: endRows }];
}

export function routeTips(model: RouteChartModel, t: Translate): ChartTip[] {
  const count = model.systems.length;
  return model.systems.map((system, i) => ({
    title: system.name,
    caption:
      i === 0
        ? t('widgetCharts.common.tip.origin')
        : i === count - 1
          ? t('widgetCharts.common.tip.destination')
          : t('widgetCharts.common.tip.jump', { n: i, count: count - 1 }),
    rows: [
      {
        label: t('widgetCharts.common.tip.security'),
        value:
          system.security === null
            ? t('widgetCharts.common.tip.unknown')
            : fixed1(shownSecurity(system.security)),
      },
      ...(model.showKills
        ? [{ label: t('widgetCharts.common.tip.kills'), value: formatCount(system.kills ?? 0) }]
        : []),
    ],
    ...(system.flag && { footer: system.flag }),
  }));
}

export function ringTip(model: RingChartModel, swatch: string, t: Translate): ChartTip {
  const [first = model.centre, ...rest] = model.lines;
  return {
    title: first,
    swatch,
    rows: [
      {
        label: t('widgetCharts.common.tip.progress'),
        value: `${Math.round(model.fraction * 100)}%`,
      },
    ],
    ...(rest.length > 0 && { footer: rest.join(' · ') }),
  };
}

export function richRowTip(
  row: { label: string; text: string; cells?: string[] },
  swatch: string,
  caption?: string
): ChartTip {
  return {
    title: row.label,
    swatch,
    ...(caption && { caption }),
    rows: [row.text, ...(row.cells ?? [])]
      .filter((value) => value !== '')
      .map((value) => ({ label: '', value })),
  };
}
