import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/lib/age';
import { clamp } from './math';

export interface TimeWindow {
  fromMs: number;
  toMs: number;
}

export interface TimelineSpan {
  key: string;
  label: string;
  atMs: number;
  startMs?: number;
}

export interface PlacedSpan extends TimelineSpan {
  row: number;
}

export interface PackedRows {
  marks: PlacedSpan[];
  rows: number;
  hidden: number;
}

export interface PackedLane<K> extends PackedRows {
  key: K;
}

const MOMENT_SHARE = 0.02;
export const DOWNTIME_UTC_HOUR = 11;
const DOWNTIME_START_MS = DOWNTIME_UTC_HOUR * HOUR_MS;
const DOWNTIME_LENGTH_MS = 15 * MINUTE_MS;

type Timing = Pick<TimelineSpan, 'atMs' | 'startMs'>;

const startOf = (span: Timing) =>
  span.startMs !== undefined && span.startMs < span.atMs ? span.startMs : undefined;

export const spanInWindow = (span: Timing, window: TimeWindow): boolean =>
  span.atMs >= window.fromMs && (startOf(span) ?? span.atMs) <= window.toMs;

interface Extent {
  from: number;
  to: number;
  moment?: number;
  start?: number;
}

const opens = (moment: Extent, bar: Extent) =>
  moment.moment !== undefined && moment.moment === bar.start;

const clashes = (a: Extent, b: Extent) =>
  a.to > b.from && a.from < b.to && !opens(a, b) && !opens(b, a);

export function packLane(
  spans: readonly TimelineSpan[],
  window: TimeWindow,
  maxRows = Infinity
): PackedRows {
  const room = (window.toMs - window.fromMs) * MOMENT_SHARE;
  const extent = (span: TimelineSpan): Extent => {
    const start = startOf(span);
    return start === undefined
      ? { from: span.atMs - room / 2, to: span.atMs + room / 2, moment: span.atMs }
      : { from: start, to: span.atMs, start };
  };
  const rows: Extent[][] = [];
  const marks: PlacedSpan[] = [];
  let hidden = 0;
  const shown = spans.filter((span) => spanInWindow(span, window)).sort((a, b) => a.atMs - b.atMs);
  for (const span of shown) {
    const own = extent(span);
    const free = rows.findIndex((row) => row.every((o) => !clashes(o, own)));
    const row = free === -1 ? rows.length : free;
    if (row >= maxRows) {
      hidden += 1;
      continue;
    }
    (rows[row] ??= []).push(own);
    const start = startOf(span);
    marks.push({
      key: span.key,
      label: span.label,
      atMs: span.atMs,
      ...(start === undefined ? {} : { startMs: start }),
      row,
    });
  }
  return { marks, rows: rows.length, hidden };
}

export function packLanes<K>(
  groups: ReadonlyMap<K, readonly TimelineSpan[]>,
  window: TimeWindow,
  maxRows = Infinity
): PackedLane<K>[] {
  const lanes: PackedLane<K>[] = [];
  for (const [key, spans] of groups) {
    const lane = packLane(spans, window, maxRows);
    if (lane.marks.length > 0) lanes.push({ key, ...lane });
  }
  return lanes.sort((a, b) => a.marks[0]!.atMs - b.marks[0]!.atMs);
}

export function downtimeWindows(window: TimeWindow): TimeWindow[] {
  const windows: TimeWindow[] = [];
  const firstDay = window.fromMs - (((window.fromMs % DAY_MS) + DAY_MS) % DAY_MS);
  for (let day = firstDay; day <= window.toMs; day += DAY_MS) {
    const fromMs = day + DOWNTIME_START_MS;
    const toMs = fromMs + DOWNTIME_LENGTH_MS;
    if (toMs > window.fromMs && fromMs < window.toMs) windows.push({ fromMs, toMs });
  }
  return windows;
}

export interface SpanProgress {
  fraction: number;
  basis: 'elapsed' | 'day';
}

export function spanProgress(span: Timing, nowMs: number): SpanProgress {
  const start = startOf(span);
  if (start !== undefined) {
    return {
      fraction: clamp((nowMs - start) / (span.atMs - start), 0, 1),
      basis: 'elapsed',
    };
  }
  return { fraction: clamp(1 - (span.atMs - nowMs) / DAY_MS, 0, 1), basis: 'day' };
}
