import { packLanes, spanProgress, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import { countdownLead } from '@/lib/duration';
import type { ChartTone, RingChartModel, RingTime, TimelineChartModel } from '../charts/types';
import {
  laneMore,
  marksAhead,
  timelineFrame,
  timelineWindow,
  windowDays,
  type FrameClock,
  type LaneSpec,
} from './timelineFrame';

const R = 'widgetCharts.common.clockRing';
const MAX_LANE_ROWS = 3;

export interface RingClock extends RingTime {
  color: ChartTone;
}

export function clockRing({ t, now }: FrameClock, { color, ...time }: RingClock): RingChartModel {
  const progress = spanProgress({ atMs: time.atMs, startMs: time.startMs }, now);
  return {
    kind: 'ring',
    fraction: progress.fraction,
    color,
    centre: countdownLead((time.atMs - now) / 1000),
    lines: [time.kind, t(`${R}.${progress.basis}`)],
    time,
    summary: t(`${R}.summary.${progress.basis}`, {
      subject: time.subject,
      kind: time.kind,
      percent: Math.floor(progress.fraction * 100),
    }),
  };
}

export interface KindLanes<K extends string> {
  lanes: readonly { key: K; spans: readonly TimelineSpan[] }[];
  label: (kind: K) => string;
  color: (kind: K) => ChartTone;
  moreLanes: (count: number) => string;
  note: (window: TimeWindow) => string;
  summary: (counts: { ahead: number; days: number; lanes: number }) => string;
}

export function kindLanes<K extends string>(
  clock: FrameClock,
  spec: LaneSpec,
  kinds: KindLanes<K>
): TimelineChartModel | undefined {
  const { t, now } = clock;
  const filled = kinds.lanes.filter((lane) => lane.spans.length > 0);
  const shown = filled.slice(0, spec.maxLanes);
  const window = timelineWindow(
    shown.flatMap((lane) => lane.spans),
    clock,
    spec
  );
  const order = shown.map((lane) => lane.key);
  const lanes = packLanes(
    new Map(shown.map((lane) => [lane.key, lane.spans])),
    window,
    MAX_LANE_ROWS
  ).sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  if (lanes.length === 0) return undefined;
  const dropped = filled.length - shown.length;
  return {
    kind: 'timeline',
    ...timelineFrame(clock, window, spec.maxTicks),
    lanes: lanes.map((lane) => ({
      key: lane.key,
      label: kinds.label(lane.key),
      color: kinds.color(lane.key),
      rows: lane.rows,
      marks: lane.marks,
      ...laneMore(t, lane.hidden),
    })),
    ...(dropped > 0 ? { moreLanes: kinds.moreLanes(dropped) } : {}),
    note: kinds.note(window),
    summary: kinds.summary({
      ahead: lanes.reduce((sum, lane) => sum + marksAhead(lane.marks, now, window), 0),
      days: windowDays(window, now),
      lanes: lanes.length,
    }),
  };
}
