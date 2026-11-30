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
import { sizeLadder } from './builderKit';
import {
  agendaByDay,
  entityLanes,
  F_SPEC,
  L_SPEC,
  timelineWindow,
  type FrameClock,
  type LaneSpec,
} from './timelineFrame';

const D = 'widgetCharts.mercenaryDens';
const MAX_LANE_ROWS = 2;

export interface DenClock {
  key: string;
  event: string;
  atMs: number;
  severity: DeadlineSeverity;
}

export interface DenChartRow {
  key: string;
  planet: string;
  detail: string;
  clocks: readonly DenClock[];
}

interface DenChartInput extends FrameClock {
  dens: readonly DenChartRow[];
}

interface PlacedClock extends DenClock {
  planet: string;
}

const leftText = (atMs: number, now: number) => formatCountdown(Math.max(0, atMs - now) / 1000);

function ring({ t, now }: DenChartInput, clocks: readonly PlacedClock[]): RingChartModel {
  const next = clocks.find((clock) => clock.severity === 'critical') ?? clocks[0]!;
  const progress = spanProgress({ atMs: next.atMs }, now);
  return {
    kind: 'ring',
    fraction: progress.fraction,
    color: 'mercenaryDen',
    centre: countdownLead((next.atMs - now) / 1000),
    lines: [next.planet, t(`${D}.ring.day`)],
    time: { subject: next.planet, kind: next.event, atMs: next.atMs },
    summary: t(`${D}.ring.summary`, {
      planet: next.planet,
      event: next.event,
      left: leftText(next.atMs, now),
      percent: Math.floor(progress.fraction * 100),
    }),
  };
}

const agenda = (input: DenChartInput, clocks: readonly PlacedClock[]): AgendaChartModel =>
  agendaByDay(
    input,
    clocks.map((clock) => ({
      atMs: clock.atMs,
      row: {
        key: clock.key,
        label: `${clock.planet} · ${clock.event}`,
        when: leftText(clock.atMs, input.now),
        clock: 'mercenaryDen',
        tone: clock.severity,
      },
    })),
    input.t(`${D}.agenda.summary`, { count: clocks.length })
  );

function timeline(input: DenChartInput, spec: LaneSpec): TimelineChartModel {
  const { t } = input;
  const window = timelineWindow(
    input.dens.flatMap((den) => den.clocks.map((clock) => ({ ...clock, label: clock.event }))),
    input,
    spec
  );
  const lanes = input.dens
    .map((den) => ({
      key: den.key,
      label: den.planet,
      detail: den.detail,
      spans: den.clocks
        .filter((clock) => clock.atMs >= window.fromMs)
        .map((clock) => ({ key: clock.key, label: clock.event, atMs: clock.atMs })),
    }))
    .filter((lane) => lane.spans.length > 0)
    .sort(
      (a, b) => Math.min(...a.spans.map((s) => s.atMs)) - Math.min(...b.spans.map((s) => s.atMs))
    );
  return entityLanes(input, window, {
    lanes,
    maxLanes: spec.maxLanes,
    maxRows: MAX_LANE_ROWS,
    maxTicks: spec.maxTicks,
    color: 'mercenaryDen',
    note: t(`${D}.timeline.note`),
    moreLanes: (count) => t(`${D}.timeline.moreLanes`, { count }),
    summary: ({ ahead, shown, days }) =>
      t(`${D}.timeline.summary`, { count: ahead, days, dens: shown }),
  });
}

export function mercenaryDenCharts(
  input: DenChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const clocks = input.dens
    .flatMap((den) => den.clocks.map((clock) => ({ ...clock, planet: den.planet })))
    .filter((clock) => clock.atMs > input.now)
    .sort((a, b) => a.atMs - b.atMs);
  if (clocks.length === 0) return undefined;
  return sizeLadder({
    S: ring(input, clocks),
    M: agenda(input, clocks),
    L: timeline(input, L_SPEC),
    F: timeline(input, F_SPEC),
  });
}
