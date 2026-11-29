import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/lib/age';
import type { CharacterBoardItem, CharacterBoardItemKind } from './board';

export interface TimeWindow {
  fromMs: number;
  toMs: number;
}

export interface TimelineMark {
  key: string;
  atMs: number;
  startMs?: number;
  subject: string;
  row: number;
}

export interface TimelineLane {
  kind: CharacterBoardItemKind;
  marks: TimelineMark[];
  rows: number;
  hidden: number;
}

const MOMENT_SHARE = 0.02;

const DOWNTIME_START_MS = 11 * HOUR_MS;
const DOWNTIME_LENGTH_MS = 15 * MINUTE_MS;

const startOf = (item: CharacterBoardItem): number | undefined =>
  item.startMs !== undefined && item.startMs < item.deadlineMs ? item.startMs : undefined;

export function boardTimelineLanes(
  items: readonly CharacterBoardItem[],
  window: TimeWindow,
  maxLanes = Infinity,
  maxRows = Infinity
): TimelineLane[] {
  const byKind = new Map<CharacterBoardItemKind, Omit<TimelineMark, 'row'>[]>();
  for (const item of items) {
    const startMs = startOf(item);
    if (item.deadlineMs < window.fromMs || (startMs ?? item.deadlineMs) > window.toMs) continue;
    const marks = byKind.get(item.kind) ?? [];
    marks.push({
      key: item.id,
      atMs: item.deadlineMs,
      subject: item.subject,
      ...(startMs === undefined ? {} : { startMs }),
    });
    byKind.set(item.kind, marks);
  }
  const room = (window.toMs - window.fromMs) * MOMENT_SHARE;
  return [...byKind]
    .map(([kind, marks]) => packLane(kind, marks, room, maxRows))
    .sort((a, b) => firstAt(a) - firstAt(b))
    .slice(0, maxLanes);
}

const firstAt = (lane: TimelineLane) => Math.min(...lane.marks.map((mark) => mark.atMs));

function packLane(
  kind: CharacterBoardItemKind,
  marks: Omit<TimelineMark, 'row'>[],
  room: number,
  maxRows: number
): TimelineLane {
  const span = (mark: Omit<TimelineMark, 'row'>) => ({
    from: mark.startMs ?? mark.atMs - room / 2,
    to: mark.startMs === undefined ? mark.atMs + room / 2 : mark.atMs,
  });
  const rowEnds: number[] = [];
  const placed: TimelineMark[] = [];
  let hidden = 0;
  for (const mark of [...marks].sort((a, b) => span(a).from - span(b).from)) {
    const { from, to } = span(mark);
    let row = rowEnds.findIndex((end) => end <= from);
    if (row === -1) row = rowEnds.length;
    if (row >= maxRows) {
      hidden += 1;
      continue;
    }
    rowEnds[row] = to;
    placed.push({ ...mark, row });
  }
  return {
    kind,
    marks: placed.sort((a, b) => a.atMs - b.atMs),
    rows: rowEnds.length,
    hidden,
  };
}

export function downtimeWindows(fromMs: number, toMs: number): TimeWindow[] {
  const windows: TimeWindow[] = [];
  for (let day = fromMs - (((fromMs % DAY_MS) + DAY_MS) % DAY_MS); day <= toMs; day += DAY_MS) {
    const start = day + DOWNTIME_START_MS;
    const end = start + DOWNTIME_LENGTH_MS;
    if (end > fromMs && start < toMs) windows.push({ fromMs: start, toMs: end });
  }
  return windows;
}

export interface ClockProgress {
  fraction: number;
  basis: 'elapsed' | 'day';
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function clockProgress(item: CharacterBoardItem, nowMs: number): ClockProgress {
  const startMs = startOf(item);
  if (startMs !== undefined) {
    return {
      fraction: clamp01((nowMs - startMs) / (item.deadlineMs - startMs)),
      basis: 'elapsed',
    };
  }
  return { fraction: clamp01(1 - (item.deadlineMs - nowMs) / DAY_MS), basis: 'day' };
}
