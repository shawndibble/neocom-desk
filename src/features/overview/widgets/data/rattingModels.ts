import { topFaction, essTotal, rattingSessions, rattingSummary } from '@/engine/ratting/sessions';
import type { RattingSession, SystemSummary } from '@/engine/ratting/sessions';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { fixed1 } from '@/lib/fixedFormat';
import { formatDuration } from '@/lib/duration';
import { formatIskCompact } from '@/lib/isk';
import { formatNumber } from '@/lib/numberLocale';
import type { Translate } from '@/lib/translate';
import type { BarsChartModel, ChartModel, ChartTip } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { besideTable } from '../tableModel';
import { blank, joinNotes, sizeLadder, statusOf, UNKNOWN, type Builder } from './builderKit';
import { dayTitle } from './chartTips';
import { journalCoverageDays, withinRange } from './chartSeries';
import type { RattingWidgetData } from './rattingLoader';
import type { KindView, NumberModel, TableCell, TableModel, TableRowModel } from './types';

const W = 'overview.widgets.ratting';
const C = 'widgetCharts.ratting';
const COMMON = 'widgetCharts.common';
const RATTING_PATH = '/wallet/journal';

export const SESSION_BARS: Readonly<Record<'S' | 'M' | 'L', number>> = { S: 6, M: 10, L: 16 };

const hoursOf = (ms: number) => ms / HOUR_MS;
const perHour = (isk: number, ms: number) => isk / hoursOf(ms);

export interface RattingFrame {
  sessions: RattingSession[];
  essIsk: number;
  summary: ReturnType<typeof rattingSummary>;
  covered: number;
}

export function rattingFrame(data: RattingWidgetData, now: number, range: number): RattingFrame {
  const windowed = data.journals.map((journal) => withinRange(journal.entries, now, range));
  const sessions = windowed
    .flatMap((entries) => rattingSessions(entries, data.factions))
    .sort((a, b) => a.start - b.start);
  const essIsk = windowed.reduce((sum, entries) => sum + essTotal(entries), 0);
  const all = data.journals.flatMap((journal) => journal.entries);
  return {
    sessions,
    essIsk,
    summary: rattingSummary(sessions, essIsk),
    covered: journalCoverageDays(all, now),
  };
}

const systemName = (t: Translate, data: RattingWidgetData, id: number | null) =>
  id === null ? t(`${W}.noSystem`) : (data.systems.get(id) ?? t(`${W}.unknownSystem`, { id }));

function systemRow(t: Translate, data: RattingWidgetData, row: SystemSummary): TableRowModel {
  const name = systemName(t, data, row.systemId);
  const faction = topFaction(row.kills, data.factions);
  const iskCell = (value: number): TableCell => ({
    text: formatIskCompact(value),
    iskAmount: value,
  });
  const hours = t(`${W}.hoursValue`, { hours: fixed1(row.hours) });
  return {
    key: String(row.systemId),
    cells: [
      name,
      formatNumber(row.sessions),
      hours,
      iskCell(row.isk),
      iskCell(row.iskPerHour),
      faction ?? UNKNOWN,
      row.tax > 0 ? iskCell(row.tax) : UNKNOWN,
    ],
    sort: [name, row.sessions, row.hours, row.isk, row.iskPerHour, faction ?? undefined, row.tax],
    detail: {
      title: name,
      facts: [
        { label: t(`${W}.col.sessions`), value: formatNumber(row.sessions) },
        { label: t(`${W}.col.hours`), value: hours },
        { label: t(`${W}.col.isk`), value: formatIskCompact(row.isk) },
        { label: t(`${W}.col.iskPerHour`), value: formatIskCompact(row.iskPerHour) },
        { label: t(`${W}.col.faction`), value: faction ?? UNKNOWN },
        { label: t(`${W}.col.tax`), value: row.tax > 0 ? formatIskCompact(row.tax) : UNKNOWN },
      ],
      place: { systemId: row.systemId, name },
    },
  };
}

export function rattingTable(
  t: Translate,
  data: RattingWidgetData,
  frame: RattingFrame,
  range: number
): TableModel {
  const column = (key: string, priority: number, align?: 'end') => ({
    key,
    label: t(`${W}.col.${key}`),
    priority,
    sortable: true,
    ...(align && { align }),
  });
  return {
    columns: [
      { ...column('system', 0), nameFloor: true },
      column('sessions', 4, 'end'),
      column('hours', 2, 'end'),
      column('isk', 3, 'end'),
      column('iskPerHour', 1, 'end'),
      column('faction', 5),
      column('tax', 6, 'end'),
    ],
    rows: frame.summary.systems.map((row) => systemRow(t, data, row)),
    emptyLine: t(`${W}.noSystems`),
    footer: partialNote(t, frame, range) || undefined,
  };
}

const sessionTip = (t: Translate, data: RattingWidgetData, s: RattingSession): ChartTip => ({
  title: `${systemName(t, data, s.systemId)} · ${formatDuration(s.durationMs / 1000)}`,
  when: { fromMs: s.start, atMs: s.end },
  rows: [
    { label: t(`${C}.tip.iskPerHour`), value: formatIskCompact(perHour(s.isk, s.durationMs)) },
    { label: t(`${C}.tip.isk`), value: formatIskCompact(s.isk) },
    ...(s.kills > 0 ? [{ label: t(`${C}.tip.kills`), value: formatNumber(s.kills) }] : []),
    ...(s.faction ? [{ label: t(`${C}.tip.faction`), value: s.faction }] : []),
    ...(s.tax > 0 ? [{ label: t(`${C}.tip.tax`), value: formatIskCompact(s.tax) }] : []),
  ],
});

function bars(
  t: Translate,
  values: readonly number[],
  tips: ChartTip[],
  note: string,
  summary: string,
  extra: Pick<BarsChartModel, 'barLabels' | 'xStart' | 'xEnd'>
): BarsChartModel {
  return {
    kind: 'bars',
    values: [...values],
    max: t(`${COMMON}.max`, { value: formatIskCompact(Math.max(...values)) }),
    tips,
    note,
    summary,
    ...extra,
  };
}

function sessionBars(
  t: Translate,
  data: RattingWidgetData,
  sessions: readonly RattingSession[],
  count: number,
  note: string,
  labelled: boolean,
  axis: boolean
): BarsChartModel | null {
  const shown = sessions.slice(-count);
  if (shown.length === 0) return null;
  const values = shown.map((s) => perHour(s.isk, s.durationMs));
  return bars(
    t,
    values,
    shown.map((s) => sessionTip(t, data, s)),
    note,
    t(`${C}.sessionsSummary`, {
      count: shown.length,
      items: shown
        .map((s, i) => `${systemName(t, data, s.systemId)} ${formatIskCompact(values[i]!)}`)
        .join(', '),
    }),
    {
      ...(labelled && { barLabels: values.map((v) => formatIskCompact(v)) }),
      ...(axis && {
        xStart: dayTitle(utcDay(shown[0]!.start)),
        xEnd: dayTitle(utcDay(shown[shown.length - 1]!.start)),
      }),
    }
  );
}

function dayBars(
  t: Translate,
  sessions: readonly RattingSession[],
  now: number,
  range: number,
  note: string
): BarsChartModel | null {
  if (sessions.length === 0) return null;
  const today = utcDay(now);
  const byDay = new Map<string, { isk: number; ms: number; sessions: number }>();
  for (const s of sessions) {
    const day = utcDay(s.start);
    const row = byDay.get(day) ?? { isk: 0, ms: 0, sessions: 0 };
    row.isk += s.isk;
    row.ms += s.durationMs;
    row.sessions += 1;
    byDay.set(day, row);
  }
  const days = Array.from({ length: range }, (_, i) => shiftUtcDate(today, i - (range - 1)));
  const rows = days.map((day) => byDay.get(day));
  const values = rows.map((row) => (row ? perHour(row.isk, row.ms) : 0));
  const dayMs = Date.parse(`${today}T00:00:00Z`);
  return bars(
    t,
    values,
    days.map((day, i) => {
      const row = rows[i];
      return {
        title: dayTitle(day),
        when: { fromMs: dayMs - (range - 1 - i) * DAY_MS, atMs: dayMs - (range - 1 - i) * DAY_MS },
        rows: row
          ? [
              { label: t(`${C}.tip.iskPerHour`), value: formatIskCompact(values[i]!) },
              { label: t(`${C}.tip.isk`), value: formatIskCompact(row.isk) },
              { label: t(`${C}.tip.hours`), value: fixed1(hoursOf(row.ms)) },
              { label: t(`${C}.tip.sessions`), value: formatNumber(row.sessions) },
            ]
          : [{ value: t(`${C}.tip.none`) }],
      };
    }),
    note,
    t(`${C}.daysSummary`, { count: byDay.size, range }),
    {
      xStart: t(`${COMMON}.daysAgo`, { count: range }),
      xEnd: t(`${COMMON}.today`),
    }
  );
}

export function rattingCharts(
  t: Translate,
  data: RattingWidgetData,
  frame: RattingFrame,
  now: number,
  range: number
): Partial<Record<WidgetSize, ChartModel>> {
  const { sessions } = frame;
  const partial = partialNote(t, frame, range);
  const note = joinNotes(t(`${C}.sessionNote`), partial);
  return (
    sizeLadder({
      S: sessionBars(t, data, sessions, SESSION_BARS.S, note, false, false),
      M: sessionBars(t, data, sessions, SESSION_BARS.M, note, true, false),
      L: sessionBars(t, data, sessions, SESSION_BARS.L, note, true, true),
      F: dayBars(t, sessions, now, range, joinNotes(t(`${C}.dayNote`), partial)),
    }) ?? {}
  );
}

const partialNote = (t: Translate, frame: RattingFrame, range: number) =>
  frame.covered > 0 && frame.covered < range
    ? t(`${W}.partial`, { count: range, covered: frame.covered })
    : '';

function numberOf(t: Translate, data: RattingWidgetData, frame: RattingFrame, range: number) {
  const { summary, sessions } = frame;
  const hasRate = summary.iskPerHour !== null;
  const notes = [
    summary.best
      ? t(`${W}.best`, {
          name: systemName(t, data, summary.best.systemId),
          isk: formatIskCompact(summary.best.iskPerHour),
        })
      : '',
    partialNote(t, frame, range),
  ].filter(Boolean);
  const number: NumberModel = {
    value: hasRate ? formatIskCompact(summary.iskPerHour!) : UNKNOWN,
    iskAmount: summary.iskPerHour ?? undefined,
    unit: t(`${W}.unit`),
    secondary: {
      text: hasRate
        ? t(`${W}.stats`, { count: sessions.length, hours: fixed1(summary.hours), days: range })
        : t(`${W}.essOnly`, { isk: formatIskCompact(summary.essIsk) }),
    },
    notes,
    tone: 'clear',
  };
  return number;
}

export const ratting: Builder = (feeds, { t, now, range, scopeAll }) => {
  const feed = scopeAll ? feeds.rattingAll : feeds.ratting;
  const data = feed?.data ?? null;
  if (!data) return blank(RATTING_PATH, statusOf(feed));
  const frame = rattingFrame(data, now, range);
  const { summary, sessions } = frame;
  const empty = sessions.length === 0 && summary.essIsk === 0;
  const table = rattingTable(t, data, frame, range);
  const beside = besideTable(table, { omit: ['faction', 'tax'] });
  const hasRows = table.rows.length > 0;
  const view: KindView = {
    ...blank(RATTING_PATH, statusOf(feed, { needsPermission: data.needsReauth, isEmpty: empty })),
    fetchedAt: data.fetchedAt,
    fromCache: data.fromCache,
    number: numberOf(t, data, frame, range),
    rows: [],
    table,
    ...(hasRows && { besideTables: { L: beside, F: beside }, belowTables: { F: table } }),
    emptyMessage: t(`${W}.emptyRange`, { count: range }),
    summary: empty
      ? t(`${W}.emptyRange`, { count: range })
      : t(`${W}.summary`, {
          isk: formatIskCompact(summary.isk),
          hours: fixed1(summary.hours),
          count: sessions.length,
          days: range,
        }),
    charts: rattingCharts(t, data, frame, now, range),
  };
  view.chart = view.charts?.M;
  return view;
};
