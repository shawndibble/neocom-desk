import { parseInstant } from '@/engine/esiInstant';
import { spanProgress, type TimelineSpan } from '@/engine/timeline';
import type { DeadlineSeverity } from '@/engine/character/severity';
import type { SkillQueueEntry } from '@/esi/endpoints';
import { sortQueueEntries, selectActiveEntryFromSorted } from '@/features/overview/overviewQueue';
import type { SkillCatalog } from '@/features/skills/skillMap';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { countdownLead, formatCountdown } from '@/lib/duration';
import type { Translate } from '@/lib/translate';
import { KIND_LABEL } from '@/features/character/calendarKindLabels';
import type { ChartModel, RingChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { joinNotes, sizeLadder } from './builderKit';
import { hbarsFromRows, queueSegments, queueStack } from './chartBuilders';
import { entityLanes, type FrameClock } from './timelineFrame';

const W = 'overview.widgets.training';
const C = 'widgetCharts.training';
const MAX_LANE_ROWS = 2;

export function skillLabeler(t: Translate, catalog: Pick<SkillCatalog, 'bySkillTypeID'>) {
  const nameOf = (skillId: number) => catalog.bySkillTypeID.get(skillId)?.name ?? `#${skillId}`;
  return (entry: Pick<SkillQueueEntry, 'skill_id' | 'finished_level'>) =>
    t(`${W}.skillLevel`, { name: nameOf(entry.skill_id), level: entry.finished_level });
}

export function queueSplit(
  t: Translate,
  queue: readonly SkillQueueEntry[],
  now: number,
  label: (entry: SkillQueueEntry) => string
): ChartModel | undefined {
  return (
    queueStack(
      t,
      queueSegments(sortQueueEntries(queue), now).map(({ entry, seconds }) => ({
        key: `${entry.skill_id}:${entry.queue_position}`,
        label: label(entry),
        seconds,
      })),
      (seconds) => formatCountdown(seconds)
    ) ?? undefined
  );
}

export type QueueState = 'notTraining' | 'training' | 'unknown';

export interface QueueFacts {
  key: string;
  name: string;
  state: QueueState;
  active: SkillQueueEntry | null;
  activeFinish: number | null;
  queueEnd: number | null;
  spans: TimelineSpan[];
}

export interface QueueSource {
  key: string;
  name: string;
  queue: readonly SkillQueueEntry[] | null;
}

export function queueFacts(
  { key, name, queue }: QueueSource,
  now: number,
  label: (entry: SkillQueueEntry) => string
): QueueFacts {
  const sorted = sortQueueEntries(queue ?? []);
  const active = selectActiveEntryFromSorted(sorted, now);
  const spans = sorted.flatMap((entry): TimelineSpan[] => {
    const finish = parseInstant(entry.finish_date);
    if (finish === null) return [];
    const start = parseInstant(entry.start_date);
    return [
      {
        key: `${key}:${entry.skill_id}:${entry.queue_position}`,
        label: label(entry),
        atMs: finish,
        ...(start === null ? {} : { startMs: start }),
      },
    ];
  });
  const live = spans.filter((span) => span.atMs > now).map((span) => span.atMs);
  return {
    key,
    name,
    state: queue === null ? 'unknown' : active ? 'training' : 'notTraining',
    active,
    activeFinish: active ? parseInstant(active.finish_date) : null,
    queueEnd: active && live.length > 0 ? Math.max(...live) : null,
    spans,
  };
}

const STATE_ORDER: Record<QueueState, number> = { notTraining: 0, training: 1, unknown: 2 };

export const byNotTrainingFirst = (a: QueueFacts, b: QueueFacts) =>
  STATE_ORDER[a.state] - STATE_ORDER[b.state] ||
  (a.queueEnd ?? Infinity) - (b.queueEnd ?? Infinity);

export const notTrainingTone = (facts: QueueFacts, alert: boolean): DeadlineSeverity =>
  facts.state === 'notTraining' && alert ? 'warning' : 'clear';

export function queueEndText(t: Translate, facts: QueueFacts, now: number): string {
  if (facts.state === 'unknown') return t('overview.board.reauth');
  if (facts.queueEnd === null) return t(`${W}.notTraining`);
  return formatCountdown(Math.max(0, facts.queueEnd - now) / 1000);
}

function levelRing(t: Translate, facts: QueueFacts, now: number): RingChartModel | undefined {
  const span = facts.spans.find((s) => s.atMs === facts.activeFinish);
  if (!span || span.startMs === undefined || facts.activeFinish === null) return undefined;
  const { fraction } = spanProgress(span, now);
  return {
    kind: 'ring',
    fraction,
    color: 'skillTraining',
    centre: countdownLead((facts.activeFinish - now) / 1000),
    lines: [span.label, t(`${C}.ring.done`)],
    time: {
      subject: span.label,
      kind: t(KIND_LABEL.skillTraining),
      atMs: facts.activeFinish,
      startMs: span.startMs,
    },
    summary: t(`${C}.ring.summary`, { skill: span.label, percent: Math.floor(fraction * 100) }),
  };
}

function rosterRing(t: Translate, all: readonly QueueFacts[]): RingChartModel | undefined {
  const known = all.filter((facts) => facts.state !== 'unknown');
  if (known.length === 0) return undefined;
  const training = known.filter((facts) => facts.state === 'training').length;
  const count = known.length - training;
  return {
    kind: 'ring',
    fraction: training / known.length,
    color: 'skillTraining',
    centre: `${training}/${known.length}`,
    lines: [t(`${C}.roster.training`), t(`${C}.roster.notTraining`, { count })],
    summary: t(`${C}.roster.summary`, { training, total: known.length, count }),
  };
}

export function rosterBars(
  t: Translate,
  all: readonly QueueFacts[],
  now: number,
  alert: boolean
): ChartModel | undefined {
  return (
    hbarsFromRows(
      t,
      all.map((facts) => ({
        key: facts.key,
        label: facts.name,
        value: facts.queueEnd === null ? 0 : facts.queueEnd - now,
        text: queueEndText(t, facts, now),
        color: notTrainingTone(facts, alert) === 'warning' ? 'warning' : 'accent',
      })),
      t(`${W}.across.chartNote`)
    ) ?? undefined
  );
}

const LANE_WINDOWS = (now: number) => ({
  L: { window: { fromMs: now - 2 * HOUR_MS, toMs: now + 2 * DAY_MS }, maxLanes: 7 },
  F: { window: { fromMs: now - 6 * HOUR_MS, toMs: now + 7 * DAY_MS }, maxLanes: 12 },
});

function queueLanes(
  clock: FrameClock,
  all: readonly QueueFacts[],
  labelOf: (facts: QueueFacts) => string
): Pick<Record<WidgetSize, ChartModel>, 'L' | 'F'> {
  const { t, now } = clock;
  const idle = all.filter((facts) => facts.state === 'notTraining').length;
  const lanes = all.map((facts) => ({
    key: facts.key,
    label: labelOf(facts),
    spans: facts.spans,
    detail:
      facts.queueEnd === null
        ? queueEndText(t, facts, now)
        : t(`${C}.lanes.ends`, { duration: queueEndText(t, facts, now) }),
  }));
  const chart = ({ window, maxLanes }: ReturnType<typeof LANE_WINDOWS>['L']) =>
    entityLanes(clock, window, {
      lanes,
      maxLanes,
      maxRows: MAX_LANE_ROWS,
      color: 'skillTraining',
      note: t(`${C}.lanes.note`),
      moreLanes: (count) => t(`${C}.lanes.moreCharacters`, { count }),
      summary: ({ ahead, shown, days }) =>
        joinNotes(
          t(`${C}.lanes.summary`, { count: ahead, days }),
          t(`${C}.lanes.characters`, { count: shown, idle })
        ),
    });
  const { L, F } = LANE_WINDOWS(now);
  return { L: chart(L), F: chart(F) };
}

export function queueCharts(
  clock: FrameClock,
  facts: QueueFacts
): Partial<Record<WidgetSize, ChartModel>> {
  const ring = levelRing(clock.t, facts, clock.now);
  return {
    ...sizeLadder({ S: ring }),
    ...queueLanes(clock, [facts], () => clock.t(`${C}.lanes.queue`)),
  };
}

export function rosterCharts(
  clock: FrameClock,
  all: readonly QueueFacts[]
): Partial<Record<WidgetSize, ChartModel>> {
  const ring = rosterRing(clock.t, all);
  return { ...sizeLadder({ S: ring }), ...queueLanes(clock, all, (facts) => facts.name) };
}
