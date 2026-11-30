import { packLane, spanProgress, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/lib/age';
import { formatCountdown } from '@/lib/duration';
import type { ColonyProgramSpan } from '../../data/boardData';
import type {
  BulletChartModel,
  BulletRow,
  ChartModel,
  RingChartModel,
  TimelineChartModel,
} from '../charts/types';
import { BULLET_ROWS } from '../charts/sizing';
import type { WidgetSize } from '../kinds';
import { laneMore, timelineFrame, windowDays, type FrameClock } from './timelineFrame';

const C = 'overview.widgets.chart.planetary';
const SOON_MS = 12 * HOUR_MS;
const MAX_LANE_ROWS = 2;

export interface PlanetaryChartColony {
  key: string;
  name: string;
  kind: 'running' | 'expired' | 'idle';
  state: string;
  programs: readonly ColonyProgramSpan[] | undefined;
}

interface PlanetaryChartInput extends FrameClock {
  colonies: readonly PlanetaryChartColony[];
}

const remainingText = (ms: number) => formatCountdown(Math.max(0, ms) / 1000);

function soonestLive(colony: PlanetaryChartColony, now: number): ColonyProgramSpan | undefined {
  return (colony.programs ?? [])
    .filter((program) => program.endMs > now)
    .sort((a, b) => a.endMs - b.endMs)[0];
}

const hasStart = (program: ColonyProgramSpan): program is Required<ColonyProgramSpan> =>
  program.startMs !== undefined && program.startMs < program.endMs;

function ring({ t, now, colonies }: PlanetaryChartInput): RingChartModel | undefined {
  const next = colonies
    .filter((colony) => colony.kind === 'running')
    .flatMap((colony) => {
      const program = soonestLive(colony, now);
      return program ? [{ colony, program }] : [];
    })
    .sort((a, b) => a.program.endMs - b.program.endMs)[0];
  if (!next || !hasStart(next.program)) return undefined;
  const { fraction } = spanProgress(
    { atMs: next.program.endMs, startMs: next.program.startMs },
    now
  );
  const left = remainingText(next.program.endMs - now);
  return {
    kind: 'ring',
    fraction,
    color: next.program.endMs - now < SOON_MS ? 'warning' : 'planetExtraction',
    centre: left.split(' ')[0]!,
    lines: [next.colony.name, t(`${C}.ring.elapsed`)],
    summary: t(`${C}.ring.summary`, {
      name: next.colony.name,
      left,
      percent: Math.floor(fraction * 100),
    }),
  };
}

function bullets({ t, now, colonies }: PlanetaryChartInput): BulletChartModel | undefined {
  const rows: BulletRow[] = [];
  for (const colony of colonies) {
    if (colony.kind !== 'running') {
      rows.push({
        key: colony.key,
        label: colony.name,
        value: 0,
        max: 1,
        color: colony.kind === 'expired' ? 'warning' : 'neutral',
        text: colony.state,
      });
      continue;
    }
    const program = soonestLive(colony, now);
    if (!program || !hasStart(program)) return undefined;
    const left = program.endMs - now;
    rows.push({
      key: colony.key,
      label: colony.name,
      value: left,
      max: program.endMs - program.startMs,
      color: left < SOON_MS ? 'warning' : 'planetExtraction',
      text: remainingText(left),
    });
  }
  if (rows.length === 0) return undefined;
  const running = colonies.filter((colony) => colony.kind === 'running');
  return {
    kind: 'bullet',
    rows: rows.slice(0, BULLET_ROWS),
    ...laneMore(t, rows.length - BULLET_ROWS),
    note: t(`${C}.bullet.note`),
    summary: t(`${C}.bullet.summary`, {
      count: rows.length,
      running: running.length,
      list: rows.map((row) => `${row.label}: ${row.text}`).join('; '),
    }),
  };
}

function programSpans(colony: PlanetaryChartColony, label: (n: number) => string): TimelineSpan[] {
  const runs = new Map<string, { span: ColonyProgramSpan; count: number }>();
  for (const program of colony.programs ?? []) {
    const id = `${Math.round((program.startMs ?? 0) / MINUTE_MS)}:${Math.round(program.endMs / MINUTE_MS)}`;
    const run = runs.get(id);
    if (run) run.count += 1;
    else runs.set(id, { span: program, count: 1 });
  }
  return [...runs.entries()].map(([id, { span, count }]) => ({
    key: `${colony.key}:${id}`,
    label: label(count),
    atMs: span.endMs,
    ...(span.startMs === undefined ? {} : { startMs: span.startMs }),
  }));
}

function lanes(
  input: PlanetaryChartInput,
  window: TimeWindow,
  maxLanes: number
): TimelineChartModel | undefined {
  const { t, now, colonies } = input;
  if (colonies.length === 0 || colonies.some((colony) => colony.programs === undefined)) {
    return undefined;
  }
  const shown = colonies.slice(0, maxLanes).map((colony) => ({
    colony,
    packed: packLane(
      programSpans(colony, (count) => t(`${C}.lanes.extractors`, { count })),
      window,
      MAX_LANE_ROWS
    ),
  }));
  const dropped = colonies.length - shown.length;
  const ending = shown.filter(({ colony }) => {
    const program = soonestLive(colony, now);
    return program !== undefined && program.endMs <= window.toMs;
  }).length;
  return {
    kind: 'timeline',
    ...timelineFrame(input, window),
    lanes: shown.map(({ colony, packed }) => ({
      key: colony.key,
      label: colony.name,
      color: colony.kind === 'expired' ? 'warning' : 'planetExtraction',
      rows: packed.rows,
      marks: packed.marks,
      ...(colony.kind === 'running' ? {} : { detail: colony.state }),
      ...laneMore(t, packed.hidden),
    })),
    ...(dropped > 0 ? { moreLanes: t(`${C}.lanes.moreColonies`, { count: dropped }) } : {}),
    note: t(`${C}.lanes.note`),
    summary: t(`${C}.lanes.summary`, {
      count: ending,
      colonies: shown.length,
      days: windowDays(window, now),
    }),
  };
}

export function planetaryCharts(
  input: PlanetaryChartInput
): Partial<Record<WidgetSize, ChartModel>> {
  const { now } = input;
  const small = ring(input);
  const medium = bullets(input);
  const large = lanes(input, { fromMs: now - DAY_MS, toMs: now + 3 * DAY_MS }, 7);
  const full = lanes(input, { fromMs: now - DAY_MS, toMs: now + 7 * DAY_MS }, 12);
  return {
    ...(small ? { S: small } : {}),
    ...(medium ? { M: medium } : {}),
    ...(large ? { L: large } : {}),
    ...(full ? { F: full } : {}),
  };
}
