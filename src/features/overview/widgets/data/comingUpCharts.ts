import type { CharacterBoardItem, CharacterBoardItemKind } from '@/engine/character/board';
import { spanInWindow, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import { dayStart } from '@/engine/localDay';
import { DAY_MS } from '@/lib/age';
import { formatMonthDay } from '@/lib/timestamp';
import { KIND_LABEL } from '@/features/character/calendarKindLabels';
import { comingUpEventSeverity } from '../../data/boardSeverity';
import type { ChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { joinNotes } from './builderKit';
import { clockRing, kindLanes } from './clockCharts';
import { agendaByDay, F_SPEC, L_SPEC, type FrameClock, type LaneSpec } from './timelineFrame';

const C = 'widgetCharts.comingUp';

interface ChartInput extends FrameClock {
  items: readonly CharacterBoardItem[];
  timelineItems?: readonly CharacterBoardItem[];
  next: CharacterBoardItem;
  countdown: (item: CharacterBoardItem) => string;
  days?: number;
}

const windowEnd = ({ now, days }: ChartInput) =>
  days === undefined ? Infinity : now + days * DAY_MS;

const laterNote = (t: ChartInput['t'], later: number) =>
  later > 0 ? t(`${C}.later`, { count: later }) : undefined;

const labelOf = (item: CharacterBoardItem) =>
  item.characterName ? `${item.subject} · ${item.characterName}` : item.subject;

const ring = (input: ChartInput) =>
  input.next.deadlineMs > windowEnd(input)
    ? agenda(input)
    : clockRing(input, {
        atMs: input.next.deadlineMs,
        startMs: input.next.startMs,
        subject: labelOf(input.next),
        kind: input.t(KIND_LABEL[input.next.kind]),
        color: input.next.kind,
      });

function agenda(input: ChartInput): ChartModel {
  const end = windowEnd(input);
  const shown = input.items.filter((item) => item.deadlineMs <= end);
  const chart = agendaByDay(
    input,
    shown.map((item) => ({
      atMs: item.deadlineMs,
      row: {
        key: item.id,
        label: labelOf(item),
        when: input.countdown(item),
        clock: item.kind,
        tone: comingUpEventSeverity(item.deadlineMs, input.now),
      },
    })),
    input.t(`${C}.agenda.summary`, { count: shown.length })
  );
  const note = joinNotes(
    shown.length === 0 && input.t(`${C}.agenda.none`, { days: input.days }),
    laterNote(input.t, input.items.length - shown.length)
  );
  return note ? { ...chart, note } : chart;
}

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
  const reach: TimeWindow = { fromMs: -Infinity, toMs: windowEnd(input) };
  const inReach = (span: TimelineSpan) => spanInWindow(span, reach);
  const later = [...groups.values()].flat().filter((span) => !inReach(span)).length;
  const capMs = input.days === undefined ? undefined : input.days * DAY_MS;
  const window =
    capMs === undefined ? spec : { ...spec, minMs: Math.max(spec.minMs, capMs), capMs };
  const chart = kindLanes(input, window, {
    lanes: [...groups].map(([key, spans]) => ({ key, spans: spans.filter(inReach) })),
    label: (kind) => t(KIND_LABEL[kind]),
    color: (kind) => kind,
    moreLanes: (count) => t(`${C}.timeline.moreLanes`, { count }),
    note: (window) =>
      joinNotes(
        t(`${C}.timeline.${window.toMs - now > crowdedMs ? 'noteCrowded' : 'note'}`, {
          date: formatMonthDay(new Date(dayStart(window.toMs - 1, zone)), zone),
        }),
        laterNote(t, later)
      ),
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
