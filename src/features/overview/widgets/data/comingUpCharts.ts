import type { CharacterBoardItem, CharacterBoardItemKind } from '@/engine/character/board';
import type { TimelineSpan } from '@/engine/timeline';
import { dayStart } from '@/engine/localDay';
import { DAY_MS } from '@/lib/age';
import { formatMonthDay } from '@/lib/timestamp';
import { KIND_LABEL } from '@/features/character/calendarKindLabels';
import { comingUpEventSeverity } from '../../data/boardSeverity';
import type { ChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { clockRing, kindLanes } from './clockCharts';
import { agendaByDay, F_SPEC, L_SPEC, type FrameClock, type LaneSpec } from './timelineFrame';

export { timelineWindow, type WindowSpec } from './timelineFrame';

const C = 'widgetCharts.comingUp';

interface ChartInput extends FrameClock {
  items: readonly CharacterBoardItem[];
  timelineItems?: readonly CharacterBoardItem[];
  next: CharacterBoardItem;
  countdown: (item: CharacterBoardItem) => string;
}

const labelOf = (item: CharacterBoardItem) =>
  item.characterName ? `${item.subject} · ${item.characterName}` : item.subject;

const ring = (input: ChartInput) =>
  clockRing(input, {
    atMs: input.next.deadlineMs,
    startMs: input.next.startMs,
    subject: labelOf(input.next),
    kind: input.t(KIND_LABEL[input.next.kind]),
    color: input.next.kind,
  });

const agenda = (input: ChartInput) =>
  agendaByDay(
    input,
    input.items.map((item) => ({
      atMs: item.deadlineMs,
      row: {
        key: item.id,
        label: labelOf(item),
        when: input.countdown(item),
        clock: item.kind,
        tone: comingUpEventSeverity(item.deadlineMs, input.now),
      },
    })),
    input.t(`${C}.agenda.summary`, { count: input.items.length })
  );

const spanOf = (item: CharacterBoardItem): TimelineSpan => ({
  key: item.id,
  label: labelOf(item),
  ...(item.range
    ? { atMs: item.range.endMs, startMs: item.range.startMs }
    : { atMs: item.deadlineMs, startMs: item.startMs }),
});

export function timelineSpans(
  items: readonly CharacterBoardItem[],
  fromMs: number
): Map<CharacterBoardItemKind, TimelineSpan[]> {
  const ranged = new Set(items.filter((item) => item.range).map((item) => item.sourceId));
  const groups = new Map<CharacterBoardItemKind, { soonest: number; spans: TimelineSpan[] }>();
  for (const item of items) {
    if (item.muted && item.detailId !== undefined && ranged.has(item.detailId)) continue;
    const span = spanOf(item);
    if (span.atMs < fromMs) continue;
    const group = groups.get(item.kind) ?? { soonest: item.deadlineMs, spans: [] };
    group.soonest = Math.min(group.soonest, item.deadlineMs);
    group.spans.push(span);
    groups.set(item.kind, group);
  }
  return new Map(
    [...groups]
      .sort(([, a], [, b]) => a.soonest - b.soonest)
      .map(([kind, group]) => [kind, group.spans])
  );
}

function timeline(input: ChartInput, spec: LaneSpec, crowdedMs: number): ChartModel {
  const { t, now, zone } = input;
  const groups = timelineSpans(input.timelineItems ?? input.items, now - spec.leadMs);
  const chart = kindLanes(input, spec, {
    lanes: [...groups].map(([key, spans]) => ({ key, spans })),
    label: (kind) => t(KIND_LABEL[kind]),
    color: (kind) => kind,
    moreLanes: (count) => t(`${C}.timeline.moreLanes`, { count }),
    note: (window) =>
      t(`${C}.timeline.${window.toMs - now > crowdedMs ? 'noteCrowded' : 'note'}`, {
        date: formatMonthDay(new Date(dayStart(window.toMs - 1, zone)), zone),
      }),
    summary: ({ ahead, days, lanes }) => t(`${C}.timeline.summary`, { count: ahead, days, lanes }),
  });
  return chart ?? agenda(input);
}

export function comingUpCharts(input: ChartInput): Partial<Record<WidgetSize, ChartModel>> {
  return {
    S: ring(input),
    M: agenda(input),
    L: timeline(input, L_SPEC, 60 * DAY_MS),
    F: timeline(input, F_SPEC, 120 * DAY_MS),
  };
}
