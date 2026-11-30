import type { CharacterBoardItemKind } from '@/engine/character/board';
import type { CorpBoardItem, CorpBoardItemKind } from '@/engine/corp/board';
import { dayStart } from '@/engine/localDay';
import { spanInWindow, type TimelineSpan } from '@/engine/timeline';
import { DAY_MS } from '@/lib/age';
import { formatMonthDay } from '@/lib/timestamp';
import type { ChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { joinNotes, sizeLadder } from './builderKit';
import { clockRing, kindLanes } from './clockCharts';
import { agendaByDay, F_SPEC, L_SPEC, type FrameClock, type LaneSpec } from './timelineFrame';

const D = 'widgetCharts.corpDeadlines';

const CLOCK_OF: Record<CorpBoardItemKind, CharacterBoardItemKind> = {
  structureTimer: 'structureTimer',
  sovRaid: 'skyhookRaid',
  structureFuel: 'structureFuel',
  sovHubFuel: 'structureFuel',
  moonExtraction: 'moonChunk',
  jobDelivery: 'corpJob',
  serviceOffline: 'structureTimer',
};

interface DeadlineChartInput extends FrameClock {
  items: readonly CorpBoardItem[];
  labelOf: (item: CorpBoardItem) => string;
  whatOf: (item: CorpBoardItem) => string;
  whenOf: (item: CorpBoardItem) => string;
}

const kindLabel = ({ t }: FrameClock, kind: CorpBoardItemKind) => t(`${D}.lane.${kind}`);

function ring(input: DeadlineChartInput) {
  const next = input.items.find(
    (item) => item.timing === 'timed' && (item.deadlineMs ?? 0) > input.now
  );
  if (!next || next.deadlineMs === null) return undefined;
  return clockRing(input, {
    atMs: next.deadlineMs,
    subject: input.labelOf(next),
    kind: kindLabel(input, next.kind),
    color: CLOCK_OF[next.kind],
  });
}

const agenda = (input: DeadlineChartInput) =>
  agendaByDay(
    input,
    input.items.map((item) => ({
      atMs: item.deadlineMs ?? input.now,
      untimed: item.deadlineMs === null,
      row: {
        key: item.id,
        label: `${input.labelOf(item)} · ${input.whatOf(item)}`,
        when: input.whenOf(item),
        clock: CLOCK_OF[item.kind],
        tone: item.severity,
      },
    })),
    input.t(`${D}.agenda.summary`, { count: input.items.length })
  );

function spanOf(item: CorpBoardItem, label: string): TimelineSpan | undefined {
  if (item.timing !== 'timed' || item.deadlineMs === null) return undefined;
  return { key: item.id, label, atMs: item.deadlineMs };
}

function kindSpans({ items, labelOf, now }: DeadlineChartInput) {
  const soonest = new Map<CorpBoardItemKind, number>();
  const spans = new Map<CorpBoardItemKind, TimelineSpan[]>();
  for (const item of items) {
    soonest.set(item.kind, Math.min(soonest.get(item.kind) ?? Infinity, item.deadlineMs ?? now));
    const span = spanOf(item, labelOf(item));
    if (span) spans.set(item.kind, [...(spans.get(item.kind) ?? []), span]);
  }
  return [...spans]
    .sort(([a], [b]) => soonest.get(a)! - soonest.get(b)!)
    .map(([key, timed]) => ({ key, spans: timed }));
}

function timeline(input: DeadlineChartInput, spec: LaneSpec) {
  const { t, zone } = input;
  return kindLanes(input, spec, {
    lanes: kindSpans(input),
    label: (kind) => kindLabel(input, kind),
    color: (kind) => CLOCK_OF[kind],
    moreLanes: (count) => t(`${D}.timeline.moreLanes`, { count }),
    note: (window) => {
      const later = input.items.filter((item) => {
        const span = spanOf(item, '');
        return !span || !spanInWindow(span, window);
      }).length;
      return joinNotes(
        t(`${D}.timeline.note`, {
          date: formatMonthDay(new Date(dayStart(window.toMs - 1, zone)), zone),
        }),
        later > 0 && t(`${D}.timeline.later`, { count: later })
      );
    },
    summary: ({ ahead, days, lanes }) => t(`${D}.timeline.summary`, { count: ahead, days, lanes }),
  });
}

export function corpDeadlineCharts(
  input: DeadlineChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  if (input.items.length === 0) return undefined;
  const list = agenda(input);
  return sizeLadder({
    S: ring(input),
    M: list,
    L: timeline(input, { ...L_SPEC, capMs: 7 * DAY_MS }) ?? list,
    F: timeline(input, { ...F_SPEC, capMs: 14 * DAY_MS }) ?? list,
  });
}
