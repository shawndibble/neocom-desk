import type { DeadlineSeverity } from '@/engine/character/severity';
import { dayStart } from '@/engine/localDay';
import { spanProgress } from '@/engine/timeline';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { countdownLead, formatCountdown } from '@/lib/duration';
import type {
  AgendaChartModel,
  ChartModel,
  RingChartModel,
  TimelineChartModel,
} from '../charts/types';
import type { WidgetSize } from '../kinds';
import { joinNotes, sizeLadder } from './builderKit';
import { timelineWindow, type WindowSpec } from './comingUpCharts';
import { dayLabel, entityLanes, timelineFrame, type FrameClock } from './timelineFrame';

const C = 'overview.widgets.contracts.chart';

export interface ContractChartRow {
  key: string;
  name: string;
  status: string;
  atMs: number;
  startMs?: number;
  overdue: boolean;
  tone: DeadlineSeverity;
}

interface ContractChartInput extends FrameClock {
  rows: readonly ContractChartRow[];
}

const whenText = (t: FrameClock['t'], row: ContractChartRow, now: number) =>
  row.overdue ? t(`${C}.overdue`) : formatCountdown(Math.max(0, row.atMs - now) / 1000);

function ring(
  { t, now }: ContractChartInput,
  rows: readonly ContractChartRow[]
): RingChartModel | undefined {
  const next = rows.find((row) => !row.overdue);
  if (!next) return undefined;
  const overdue = rows.filter((row) => row.overdue).length;
  const progress = spanProgress({ atMs: next.atMs, startMs: next.startMs }, now);
  return {
    kind: 'ring',
    fraction: progress.fraction,
    color: 'contractExpiry',
    centre: countdownLead((next.atMs - now) / 1000),
    lines: [next.name, t(`${C}.ring.${progress.basis}`)],
    ...(overdue > 0 ? { note: t(`${C}.ring.overdue`, { count: overdue }) } : {}),
    summary: t(`${C}.ring.summary.${progress.basis}`, {
      name: next.name,
      left: whenText(t, next, now),
      percent: Math.floor(progress.fraction * 100),
    }),
  };
}

function agenda(input: ContractChartInput, rows: readonly ContractChartRow[]): AgendaChartModel {
  const { t, now, zone } = input;
  const days = new Map<number, AgendaChartModel['days'][number]>();
  for (const row of rows) {
    const day = dayStart(Math.max(row.atMs, now), zone);
    const group = days.get(day) ?? { key: String(day), label: dayLabel(day, input), rows: [] };
    group.rows.push({
      key: row.key,
      label: row.name,
      when: whenText(t, row, now),
      clock: 'contractExpiry',
      tone: row.tone,
    });
    days.set(day, group);
  }
  return {
    kind: 'agenda',
    days: [...days.values()],
    summary: t(`${C}.agenda.summary`, { count: rows.length }),
  };
}

function timeline(
  input: ContractChartInput,
  rows: readonly ContractChartRow[],
  spec: WindowSpec,
  maxLanes: number,
  maxTicks: number
): TimelineChartModel {
  const { t, now } = input;
  const spans = rows.map((row) => ({
    key: row.key,
    label: whenText(t, row, now),
    atMs: row.atMs,
    ...(row.startMs === undefined ? {} : { startMs: row.startMs }),
  }));
  const window = timelineWindow(spans, input, spec);
  const shown = rows.flatMap((row, i) =>
    row.atMs >= window.fromMs
      ? [{ key: row.key, label: row.name, detail: row.status, spans: [spans[i]!] }]
      : []
  );
  const before = rows.length - shown.length;
  const chart = entityLanes(input, window, {
    lanes: shown,
    maxLanes,
    maxRows: 1,
    color: 'contractExpiry',
    note: joinNotes(
      t(`${C}.timeline.note`),
      before > 0 && t(`${C}.timeline.overdue`, { count: before })
    ),
    moreLanes: (count) => t(`${C}.timeline.moreLanes`, { count }),
    summary: ({ ahead, shown: lanes, days }) =>
      t(`${C}.timeline.summary`, { count: ahead, days, contracts: lanes }),
  });
  return { ...chart, ...timelineFrame(input, window, maxTicks) };
}

export function contractsCharts(
  input: ContractChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const rows = [...input.rows].sort((a, b) => a.atMs - b.atMs);
  if (rows.length === 0) return undefined;
  return sizeLadder({
    S: ring(input, rows),
    M: agenda(input, rows),
    L: timeline(input, rows, { leadMs: 2 * HOUR_MS, minMs: 2 * DAY_MS }, 7, 7),
    F: timeline(input, rows, { leadMs: 6 * HOUR_MS, minMs: 7 * DAY_MS }, 10, 14),
  });
}
