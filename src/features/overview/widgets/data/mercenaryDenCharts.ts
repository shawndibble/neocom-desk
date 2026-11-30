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
import { sizeLadder } from './builderKit';
import { timelineWindow, type WindowSpec } from './comingUpCharts';
import { dayLabel, entityLanes, timelineFrame, type FrameClock } from './timelineFrame';

const D = 'overview.widgets.mercenaryDens.chart';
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
    summary: t(`${D}.ring.summary`, {
      planet: next.planet,
      event: next.event,
      left: leftText(next.atMs, now),
      percent: Math.floor(progress.fraction * 100),
    }),
  };
}

function agenda(input: DenChartInput, clocks: readonly PlacedClock[]): AgendaChartModel {
  const { t, now, zone } = input;
  const days = new Map<number, AgendaChartModel['days'][number]>();
  for (const clock of clocks) {
    const day = dayStart(clock.atMs, zone);
    const group = days.get(day) ?? { key: String(day), label: dayLabel(day, input), rows: [] };
    group.rows.push({
      key: clock.key,
      label: `${clock.planet} · ${clock.event}`,
      when: leftText(clock.atMs, now),
      clock: 'mercenaryDen',
      tone: clock.severity,
    });
    days.set(day, group);
  }
  return {
    kind: 'agenda',
    days: [...days.values()],
    summary: t(`${D}.agenda.summary`, { count: clocks.length }),
  };
}

function timeline(
  input: DenChartInput,
  spec: WindowSpec,
  maxLanes: number,
  maxTicks: number
): TimelineChartModel {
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
  const chart = entityLanes(input, window, {
    lanes,
    maxLanes,
    maxRows: MAX_LANE_ROWS,
    color: 'mercenaryDen',
    note: t(`${D}.timeline.note`),
    moreLanes: (count) => t(`${D}.timeline.moreLanes`, { count }),
    summary: ({ ahead, shown, days }) =>
      t(`${D}.timeline.summary`, { count: ahead, days, dens: shown }),
  });
  return { ...chart, ...timelineFrame(input, window, maxTicks) };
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
    L: timeline(input, { leadMs: 2 * HOUR_MS, minMs: 2 * DAY_MS }, 7, 7),
    F: timeline(input, { leadMs: 6 * HOUR_MS, minMs: 7 * DAY_MS }, 10, 14),
  });
}
