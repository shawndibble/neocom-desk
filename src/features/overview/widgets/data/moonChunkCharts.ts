import type { DeadlineSeverity } from '@/engine/character/severity';
import type { BoardExtractionSource } from '@/engine/corp/board';
import { beltWindow, type BeltWindow } from '@/engine/corpTaxBook/extraction';
import { dayStart } from '@/engine/localDay';
import { spanProgress } from '@/engine/timeline';
import { DAY_MS } from '@/lib/age';
import { countdownLead, formatCountdown } from '@/lib/duration';
import { eveCalendarTime } from '@/lib/eveTime';
import { formatMonthDay, formatTimeOfDay } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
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
  capLanes,
  entityLanes,
  F_SPEC,
  L_SPEC,
  timelineWindow,
  type EntityLane,
  type FrameClock,
  type LaneSpec,
} from './timelineFrame';
import type { TableModel } from './types';

const M = 'widgetCharts.moonChunks';
const MAX_LANE_ROWS = 2;
const DRILL_PX = 96;
const TIME_PX = 120;

export interface ChunkClock {
  source: BoardExtractionSource;
  key: string;
  name: string;
  corp?: string;
  tone: DeadlineSeverity;
}

interface ChunkChartInput extends FrameClock {
  chunks: readonly ChunkClock[];
}

const beltMinable = ({ state }: BeltWindow) => state === 'ready' || state === 'fractured';

interface Placed {
  chunk: ChunkClock;
  belt: BeltWindow;
}

const place = (chunks: readonly ChunkClock[], now: number): Placed[] =>
  chunks.map((chunk) => ({ chunk, belt: beltWindow(chunk.source, now) }));
const deadlineOf = ({ chunk, belt }: Placed) =>
  beltMinable(belt) || belt.state === 'expired' ? belt.expiresMs : chunk.source.chunkArrivalMs;
const byDeadline = (a: Placed, b: Placed) => deadlineOf(a) - deadlineOf(b);
const named = (chunk: ChunkClock) => (chunk.corp ? `${chunk.corp} · ${chunk.name}` : chunk.name);
const startOf = ({ extractionStartMs, chunkArrivalMs }: BoardExtractionSource) =>
  extractionStartMs !== undefined && extractionStartMs < chunkArrivalMs
    ? extractionStartMs
    : undefined;

function ring({ t, now, chunks }: ChunkChartInput): RingChartModel | undefined {
  const placed = place(chunks, now);
  const minable = placed.filter(({ belt }) => beltMinable(belt)).sort(byDeadline)[0];
  const next = placed.filter(({ belt }) => belt.state === 'extracting').sort(byDeadline)[0];
  const shown = minable ?? next;
  if (!shown) return undefined;
  const { chunk, belt } = shown;
  const { chunkArrivalMs, extractionStartMs } = chunk.source;
  const span = minable
    ? { atMs: belt.expiresMs, startMs: chunkArrivalMs }
    : { atMs: chunkArrivalMs, startMs: extractionStartMs };
  const progress = spanProgress(span, now);
  const basis = minable ? 'minable' : progress.basis;
  const stage = minable
    ? 'minable'
    : startOf(chunk.source) === undefined
      ? 'arrives'
      : 'extracting';
  const left = (deadlineOf(shown) - now) / 1000;
  return {
    kind: 'ring',
    fraction: progress.fraction,
    color: 'moonChunk',
    centre: countdownLead(left),
    lines: [named(chunk), t(`${M}.ring.${basis}`)],
    time: {
      subject: named(chunk),
      kind: t(`${M}.timeline.${stage}`),
      atMs: span.atMs,
      ...(span.startMs !== undefined && { startMs: span.startMs }),
    },
    summary: t(`${M}.ring.summary.${basis}`, {
      name: named(chunk),
      when: formatCountdown(left),
      percent: Math.floor(progress.fraction * 100),
    }),
  };
}

function agenda(input: ChunkChartInput): AgendaChartModel {
  const { t, now, zone, chunks } = input;
  const ordered = place(chunks, now)
    .filter(({ belt }) => belt.state === 'extracting' || beltMinable(belt))
    .sort(byDeadline);
  return agendaByDay(
    input,
    ordered.map((placed) => {
      const { chunk, belt } = placed;
      const at = deadlineOf(placed);
      return {
        atMs: at,
        row: {
          key: chunk.key,
          label: beltMinable(belt)
            ? t(`${M}.agenda.minable`, {
                name: named(chunk),
                time: formatTimeOfDay(new Date(at), zone),
              })
            : named(chunk),
          when: formatCountdown((at - now) / 1000),
          clock: 'moonChunk',
          tone: chunk.tone,
        },
      };
    }),
    t(`${M}.agenda.summary`, { count: ordered.length })
  );
}

function chunkSpans(t: Translate, { chunk, belt }: Placed): EntityLane['spans'] {
  const { key } = chunk;
  const arrivalMs = chunk.source.chunkArrivalMs;
  const startMs = startOf(chunk.source);
  const extracting =
    startMs === undefined
      ? { key: `${key}:arrives`, label: t(`${M}.timeline.arrives`), atMs: arrivalMs }
      : {
          key: `${key}:extracting`,
          label: t(`${M}.timeline.extracting`),
          atMs: arrivalMs,
          startMs,
        };
  if (belt.expiresMs <= arrivalMs) return [extracting];
  return [
    extracting,
    {
      key: `${key}:minable`,
      label: t(`${M}.timeline.minable`),
      atMs: belt.expiresMs,
      startMs: arrivalMs,
      color: 'success',
    },
  ];
}

const refineryOf = ({ source }: ChunkClock) =>
  `${source.corporation?.id ?? ''}:${source.structureId}`;

function refineryLanes(t: Translate, placed: readonly Placed[]): EntityLane[] {
  const lanes = new Map<string, EntityLane>();
  for (const clock of [...placed].sort(byDeadline)) {
    const key = refineryOf(clock.chunk);
    const lane = lanes.get(key);
    const spans = chunkSpans(t, clock);
    lanes.set(
      key,
      lane
        ? { ...lane, spans: [...lane.spans, ...spans] }
        : {
            key,
            label: clock.chunk.name,
            spans,
            ...(clock.chunk.corp ? { detail: clock.chunk.corp } : {}),
          }
    );
  }
  return [...lanes.values()];
}

function timeline(input: ChunkChartInput, spec: LaneSpec): TimelineChartModel | undefined {
  const { t, now, zone, chunks } = input;
  const { maxLanes, maxTicks } = spec;
  const lanes = refineryLanes(t, place(chunks, now));
  if (lanes.length === 0) return undefined;
  const shown = capLanes(lanes, maxLanes).shown.flatMap((lane) => lane.spans);
  const window = timelineWindow(shown, input, spec);
  return entityLanes(input, window, {
    lanes,
    maxLanes,
    maxTicks,
    maxRows: MAX_LANE_ROWS,
    color: 'moonChunk',
    note: t(`${M}.timeline.note`, {
      date: formatMonthDay(new Date(dayStart(window.toMs - 1, zone)), zone),
    }),
    moreLanes: (count) => t(`${M}.timeline.moreLanes`, { count }),
    summary: ({ ahead, shown: refineries, days }) =>
      t(`${M}.timeline.summary`, { count: ahead, days, refineries }),
  });
}

export function moonChunkCharts(
  input: ChunkChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  if (input.chunks.length === 0) return undefined;
  return sizeLadder({
    S: ring(input),
    M: agenda(input),
    L: timeline(input, L_SPEC),
    F: timeline(input, F_SPEC),
  });
}

function cycleText(t: Translate, now: number, { source }: ChunkClock): string {
  const startMs = startOf(source);
  if (startMs === undefined) return t(`${M}.below.noStart`);
  const progress = spanProgress({ atMs: source.chunkArrivalMs, startMs }, now);
  return t(`${M}.below.cycle`, {
    percent: Math.floor(progress.fraction * 100),
    days: Math.round((source.chunkArrivalMs - startMs) / DAY_MS),
  });
}

function expiryText(t: Translate, now: number, { source }: ChunkClock): string {
  const belt = beltWindow(source, now);
  const time = eveCalendarTime(belt.expiresMs);
  return belt.fullyMined ? t(`${M}.below.fullyMined`, { time }) : time;
}

export function chunkCycleTable(
  t: Translate,
  now: number,
  chunks: readonly ChunkClock[]
): TableModel {
  const corp = chunks.some((chunk) => chunk.corp);
  return {
    fitWidth: true,
    columns: [
      {
        key: 'drill',
        label: t('overview.widgets.moonChunks.col.drill'),
        priority: 0,
        minWidth: DRILL_PX,
      },
      ...(corp
        ? [{ key: 'corp', label: t('overview.widgets.moonChunks.col.corp'), priority: 5 }]
        : []),
      {
        key: 'arrives',
        label: t(`${M}.below.arrives`),
        align: 'end' as const,
        priority: 1,
        minWidth: TIME_PX,
      },
      {
        key: 'fracture',
        label: t(`${M}.below.fracture`),
        align: 'end' as const,
        priority: 3,
        minWidth: TIME_PX,
      },
      {
        key: 'expires',
        label: t(`${M}.below.expires`),
        align: 'end' as const,
        priority: 2,
        minWidth: TIME_PX,
      },
      { key: 'cycle', label: t(`${M}.below.extraction`), align: 'end' as const, priority: 4 },
    ],
    rows: chunks.map((chunk) => ({
      key: chunk.key,
      cells: [
        chunk.name,
        ...(corp ? [chunk.corp ?? ''] : []),
        eveCalendarTime(chunk.source.chunkArrivalMs),
        eveCalendarTime(chunk.source.naturalDecayMs),
        expiryText(t, now, chunk),
        cycleText(t, now, chunk),
      ],
      tone: chunk.tone,
    })),
  };
}
