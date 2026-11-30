import { parseInstant } from '@/engine/esiInstant';
import { packLane, spanProgress, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import type { SkillQueueEntry } from '@/esi/endpoints';
import { sortQueueEntries, selectActiveEntryFromSorted } from '@/features/overview/overviewQueue';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { formatCountdown } from '@/lib/duration';
import type { Translate } from '@/lib/translate';
import type { ChartModel, RingChartModel, TimelineChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { laneMore, timelineFrame, windowDays, type FrameClock } from './timelineFrame';

const C = 'overview.widgets.training.chart';
const MAX_LANE_ROWS = 2;

export interface QueueFacts {
  key: string;
  name: string;
  active: SkillQueueEntry | null;
  activeFinish: number | null;
  queueEnd: number | null;
  spans: TimelineSpan[];
}

export function queueFacts(
  key: string,
  name: string,
  queue: readonly SkillQueueEntry[],
  now: number,
  skillLevel: (entry: SkillQueueEntry) => string
): QueueFacts {
  const sorted = sortQueueEntries(queue);
  const active = selectActiveEntryFromSorted(sorted, now);
  const spans: TimelineSpan[] = [];
  let previous: number | null = null;
  for (const entry of sorted) {
    const finish = parseInstant(entry.finish_date);
    if (finish === null) continue;
    const start = parseInstant(entry.start_date) ?? previous;
    spans.push({
      key: `${key}:${entry.skill_id}:${entry.queue_position}`,
      label: skillLevel(entry),
      atMs: finish,
      ...(start === null ? {} : { startMs: start }),
    });
    previous = finish;
  }
  const live = spans.filter((span) => span.atMs > now);
  return {
    key,
    name,
    active,
    activeFinish: active ? parseInstant(active.finish_date) : null,
    queueEnd: active && live.length > 0 ? Math.max(...live.map((span) => span.atMs)) : null,
    spans,
  };
}

export const isTraining = (facts: QueueFacts) => facts.active !== null;

export function byNotTrainingFirst(a: QueueFacts, b: QueueFacts): number {
  return (
    Number(isTraining(a)) - Number(isTraining(b)) ||
    (a.queueEnd ?? Infinity) - (b.queueEnd ?? Infinity)
  );
}

function skillRing(t: Translate, facts: QueueFacts, now: number): RingChartModel | undefined {
  const span = facts.spans.find((s) => s.atMs === facts.activeFinish);
  if (!span || facts.activeFinish === null) return undefined;
  const progress = spanProgress(span, now);
  return {
    kind: 'ring',
    fraction: progress.fraction,
    color: 'skillTraining',
    centre: formatCountdown((facts.activeFinish - now) / 1000).split(' ')[0]!,
    lines: [span.label, t(`${C}.ring.${progress.basis}`)],
    summary: t(`${C}.ring.summary.${progress.basis}`, {
      skill: span.label,
      percent: Math.floor(progress.fraction * 100),
    }),
  };
}

function rosterRing(t: Translate, all: readonly QueueFacts[]): RingChartModel | undefined {
  if (all.length === 0) return undefined;
  const training = all.filter(isTraining).length;
  const count = all.length - training;
  return {
    kind: 'ring',
    fraction: training / all.length,
    color: 'skillTraining',
    centre: `${training}/${all.length}`,
    lines: [t(`${C}.roster.training`), t(`${C}.roster.notTraining`, { count })],
    summary: t(`${C}.roster.summary`, { training, total: all.length, count }),
  };
}

function laneDetail(t: Translate, facts: QueueFacts, now: number): string {
  return facts.queueEnd === null
    ? t(`${C}.lanes.notTraining`)
    : t(`${C}.lanes.ends`, { duration: formatCountdown((facts.queueEnd - now) / 1000) });
}

function lanes(
  clock: FrameClock,
  all: readonly QueueFacts[],
  window: TimeWindow,
  maxLanes: number,
  laneLabel: (facts: QueueFacts) => string
): TimelineChartModel {
  const { t, now } = clock;
  const shown = all.slice(0, maxLanes).map((facts) => ({
    facts,
    packed: packLane(facts.spans, window, MAX_LANE_ROWS),
  }));
  const dropped = all.length - shown.length;
  const ahead = shown.reduce(
    (sum, { packed }) =>
      sum + packed.marks.filter((mark) => mark.atMs >= now && mark.atMs <= window.toMs).length,
    0
  );
  return {
    kind: 'timeline',
    ...timelineFrame(clock, window),
    lanes: shown.map(({ facts, packed }) => ({
      key: facts.key,
      label: laneLabel(facts),
      color: 'skillTraining',
      rows: packed.rows,
      marks: packed.marks,
      detail: laneDetail(t, facts, now),
      ...laneMore(t, packed.hidden),
    })),
    ...(dropped > 0 ? { moreLanes: t(`${C}.lanes.moreCharacters`, { count: dropped }) } : {}),
    note: t(`${C}.lanes.note`),
    summary: [
      t(`${C}.lanes.summary`, { count: ahead, days: windowDays(window, now) }),
      t(`${C}.lanes.characters`, {
        count: shown.length,
        idle: all.filter((facts) => !isTraining(facts)).length,
      }),
    ].join(' '),
  };
}

const windows = (now: number) => ({
  L: { fromMs: now - 2 * HOUR_MS, toMs: now + 2 * DAY_MS },
  F: { fromMs: now - 6 * HOUR_MS, toMs: now + 7 * DAY_MS },
});

export function queueCharts(
  clock: FrameClock,
  facts: QueueFacts
): Partial<Record<WidgetSize, ChartModel>> {
  const { t, now } = clock;
  const ring = skillRing(t, facts, now);
  const label = () => t(`${C}.lanes.queue`);
  const { L, F } = windows(now);
  return {
    ...(ring ? { S: ring } : {}),
    L: lanes(clock, [facts], L, 1, label),
    F: lanes(clock, [facts], F, 1, label),
  };
}

export function rosterCharts(
  clock: FrameClock,
  all: readonly QueueFacts[]
): Partial<Record<WidgetSize, ChartModel>> {
  const ring = rosterRing(clock.t, all);
  const label = (facts: QueueFacts) => facts.name;
  const { L, F } = windows(clock.now);
  return {
    ...(ring ? { S: ring } : {}),
    L: lanes(clock, all, L, 7, label),
    F: lanes(clock, all, F, 12, label),
  };
}
