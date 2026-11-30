import type { DeadlineSeverity } from '@/engine/character/severity';
import { spanProgress } from '@/engine/timeline';
import { countdownLead, formatCountdown } from '@/lib/duration';
import type {
  AgendaChartModel,
  ChartModel,
  RingChartModel,
  TimelineChartModel,
} from '../charts/types';
import type { WidgetSize } from '../kinds';
import { joinNotes, sizeLadder } from './builderKit';
import {
  agendaByDay,
  entityLanes,
  F_SPEC,
  L_SPEC,
  timelineWindow,
  type FrameClock,
  type LaneSpec,
} from './timelineFrame';

const C = 'widgetCharts.contracts';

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
    time: {
      subject: next.name,
      kind: next.status,
      atMs: next.atMs,
      ...(next.startMs !== undefined && { startMs: next.startMs }),
    },
    ...(overdue > 0 ? { note: t(`${C}.ring.overdue`, { count: overdue }) } : {}),
    summary: t(`${C}.ring.summary.${progress.basis}`, {
      name: next.name,
      left: whenText(t, next, now),
      percent: Math.floor(progress.fraction * 100),
    }),
  };
}

const agenda = (input: ContractChartInput, rows: readonly ContractChartRow[]): AgendaChartModel =>
  agendaByDay(
    input,
    rows.map((row) => ({
      atMs: row.atMs,
      row: {
        key: row.key,
        label: row.name,
        when: whenText(input.t, row, input.now),
        clock: 'contractExpiry',
        tone: row.tone,
      },
    })),
    input.t(`${C}.agenda.summary`, { count: rows.length })
  );

function timeline(
  input: ContractChartInput,
  rows: readonly ContractChartRow[],
  spec: LaneSpec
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
  return entityLanes(input, window, {
    lanes: shown,
    maxLanes: spec.maxLanes,
    maxRows: 1,
    maxTicks: spec.maxTicks,
    color: 'contractExpiry',
    note: joinNotes(
      t(`${C}.timeline.note`),
      before > 0 && t(`${C}.timeline.overdue`, { count: before })
    ),
    moreLanes: (count) => t(`${C}.timeline.moreLanes`, { count }),
    summary: ({ ahead, shown: lanes, days }) =>
      t(`${C}.timeline.summary`, { count: ahead, days, contracts: lanes }),
  });
}

export function contractsCharts(
  input: ContractChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const rows = [...input.rows].sort((a, b) => a.atMs - b.atMs);
  if (rows.length === 0) return undefined;
  return sizeLadder({
    S: ring(input, rows),
    M: agenda(input, rows),
    L: timeline(input, rows, L_SPEC),
    F: timeline(input, rows, F_SPEC),
  });
}
