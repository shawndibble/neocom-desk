import type { PlacedSpan } from '@/engine/timeline';
import { spanProgress } from '@/engine/timeline';
import { shownSecurity } from '@/engine/securityStatus';
import { dayStart } from '@/engine/localDay';
import { KIND_LABEL } from '@/features/character/calendarKindLabels';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { formatCountdown } from '@/lib/duration';
import { fixed1 } from '@/lib/fixedFormat';
import { formatCount } from '@/lib/formatCount';
import { formatDateWithYear } from '@/lib/formatDateTick';
import { formatIskCompact, formatIskCompactSigned } from '@/lib/isk';
import { formatLocalDate } from '@/lib/localDate';
import { shareText, signTone } from '@/lib/share';
import { formatFullTimestamp, formatTimeOfDay, formatWeekday } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import { toneColor } from './palette';
import { weekdayOf } from './punchcardGeometry';
import type {
  AgendaRow,
  CalendarHeatmapChartModel,
  ChartTip,
  ChartTipRow,
  ChartTipWhen,
  PunchcardChartModel,
  RingChartModel,
  RouteChartModel,
  StackRow,
  WaterfallChartModel,
} from './types';

export type TipZone = 'UTC' | undefined;

export interface TipContext {
  t: Translate;
  zone: TipZone;
  now: number;
}

const seconds = (ms: number) => ms / 1000;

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
  const start = mark.startMs;
  const bar = start !== undefined && start < mark.atMs;
  return {
    title: mark.label,
    caption: [place.lane, ...place.notes].filter(Boolean).join(' · '),
    swatch: place.swatch,
    when: bar ? { fromMs: start, atMs: mark.atMs } : { atMs: mark.atMs },
    rows: bar ? barRows(start, mark.atMs, nowMs, t) : momentRows(mark.atMs, nowMs, t),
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

export function partTip(
  part: { label: string; value: number; text?: string },
  whole: number,
  swatch: string,
  t: Translate
): ChartTip {
  return {
    title: part.label,
    swatch,
    rows: [
      { label: t('widgetCharts.common.tip.value'), value: part.text ?? formatCount(part.value) },
      { label: t('widgetCharts.common.tip.share'), value: shareText(part.value, whole) },
    ],
  };
}

export function stackRowTip(
  row: StackRow,
  legend: readonly { key: string; label: string }[],
  t: Translate
): ChartTip {
  const total = row.parts.reduce((sum, part) => sum + Math.max(0, part.value), 0);
  return {
    title: row.label,
    rows: [
      ...(row.text ? [{ label: t('widgetCharts.common.tip.total'), value: row.text }] : []),
      ...row.parts
        .filter((part) => part.value > 0)
        .map((part) => ({
          label: legend.find((entry) => entry.key === part.key)?.label ?? part.key,
          value: shareText(part.value, total),
        })),
    ],
  };
}

export function agendaTip(row: AgendaRow, nowMs: number, t: Translate): ChartTip {
  const place = { lane: t(KIND_LABEL[row.clock]), notes: [], swatch: toneColor(row.clock) };
  if (row.atMs === undefined) {
    return {
      title: row.label,
      caption: place.lane,
      swatch: place.swatch,
      rows: [{ label: t('widgetCharts.common.tip.when'), value: row.when }],
    };
  }
  return timelineTip({ label: row.label, atMs: row.atMs, startMs: row.startMs }, place, nowMs, t);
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
            tone: signTone(day.value),
          }
        : { label: t('widgetCharts.common.tip.total'), value: formatCount(day.value) },
    ],
  };
}

const startOfUtcWeek = (nowMs: number) => dayStart(nowMs, 'UTC') - weekdayOf(nowMs) * DAY_MS;

export function punchcardTip(
  values: PunchcardChartModel['values'],
  row: number,
  hour: number,
  nowMs: number,
  t: Translate
): ChartTip {
  const count = values[row]?.[hour] ?? 0;
  const week = values.flat().reduce((sum, v) => sum + v, 0);
  const fromMs = startOfUtcWeek(nowMs) + row * DAY_MS + hour * HOUR_MS;
  const from = new Date(fromMs);
  const slot = t('widgetCharts.common.tip.slot', {
    day: formatWeekday(from, 'UTC'),
    from: formatTimeOfDay(from, 'UTC'),
    to: formatTimeOfDay(new Date(fromMs + HOUR_MS), 'UTC'),
  });
  return {
    title: t('widgetCharts.common.tip.eve', { time: slot }),
    when: { fromMs, atMs: fromMs + HOUR_MS },
    rows: [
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
      { label: t('widgetCharts.common.tip.change'), value: step.text, tone: signTone(step.delta) },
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
      tone: signTone(change),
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

function leftRows(atMs: number, nowMs: number, t: Translate): ChartTipRow[] {
  return atMs > nowMs
    ? [{ label: t('widgetCharts.common.tip.remaining'), value: countdown(atMs - nowMs) }]
    : [
        {
          label: t('widgetCharts.common.tip.ended'),
          value: t('widgetCharts.common.tip.ago', { time: countdown(nowMs - atMs) }),
        },
      ];
}

export function ringTip(
  model: RingChartModel,
  swatch: string,
  nowMs: number,
  t: Translate
): ChartTip {
  const progress = {
    label: t('widgetCharts.common.tip.progress'),
    value: `${Math.floor(model.fraction * 100)}%`,
  };
  const { time } = model;
  if (!time) {
    const [first = model.centre, ...rest] = model.lines;
    return {
      title: first,
      swatch,
      rows: [progress],
      ...(rest.length > 0 && { footer: rest.join(' · ') }),
    };
  }
  const start = time.startMs;
  const ranged = start !== undefined && start < time.atMs;
  return {
    title: time.subject,
    caption: time.kind,
    swatch,
    when: ranged ? { fromMs: start, atMs: time.atMs } : { atMs: time.atMs },
    rows: [
      progress,
      ...(ranged
        ? [{ label: t('widgetCharts.common.tip.duration'), value: countdown(time.atMs - start) }]
        : []),
      ...leftRows(time.atMs, nowMs, t),
    ],
    ...(model.note && { footer: model.note }),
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
      .map((value) => ({ value })),
  };
}
