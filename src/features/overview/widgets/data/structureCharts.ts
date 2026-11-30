import type { CorpBoardItem } from '@/engine/corp/board';
import { packLanes, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import { structureStateLabel } from '@/features/corp/boardSources';
import { structureWhen } from '@/features/corp/structures/structureRows';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { BulletChartModel, BulletRow, ChartModel, TimelineChartModel } from '../charts/types';
import { BULLET_ROWS } from '../charts/sizing';
import type { WidgetSize } from '../kinds';
import { laneMore, timelineFrame, windowDays, type FrameClock } from './timelineFrame';

const C = 'overview.widgets.chart.structures';
const FUEL_MAX_DAYS = 30;
const FUEL_TARGET_DAYS = 7;
const MAX_LANE_ROWS = 2;
const MAX_LANES = 10;

export interface StructureChartRow {
  id: number | string;
  name: string;
  fuel: CorpBoardItem | undefined;
  timer: CorpBoardItem | undefined;
}

interface StructureChartInput extends FrameClock {
  rows: readonly StructureChartRow[];
}

function fuelRow(t: FrameClock['t'], row: StructureChartRow): BulletRow | undefined {
  const fuel = row.fuel;
  if (!fuel || fuel.timing !== 'timed') return undefined;
  const days = Math.max(0, fuel.remainingMs ?? 0) / DAY_MS;
  return {
    key: String(row.id),
    label: row.name,
    value: days,
    max: FUEL_MAX_DAYS,
    target: FUEL_TARGET_DAYS,
    color: days < FUEL_TARGET_DAYS ? 'warning' : 'neutral',
    text: structureWhen(fuel, t),
  };
}

function fuelBullets(
  t: FrameClock['t'],
  rows: readonly StructureChartRow[],
  only?: 'lowest'
): BulletChartModel | undefined {
  const bullets = rows
    .flatMap((row) => fuelRow(t, row) ?? [])
    .sort((a, b) => a.value - b.value)
    .slice(0, only === 'lowest' ? 1 : undefined);
  if (bullets.length === 0) return undefined;
  const low = bullets.filter((row) => row.value < FUEL_TARGET_DAYS).length;
  const lowest = bullets[0]!;
  return {
    kind: 'bullet',
    rows: bullets.slice(0, BULLET_ROWS),
    ...laneMore(t, bullets.length - BULLET_ROWS),
    note: t(`${C}.bullet.note`, { max: FUEL_MAX_DAYS, target: FUEL_TARGET_DAYS }),
    summary:
      only === 'lowest'
        ? t(`${C}.bullet.lowest`, { name: lowest.label, when: lowest.text })
        : t(`${C}.bullet.summary`, {
            count: bullets.length,
            low,
            target: FUEL_TARGET_DAYS,
            name: lowest.label,
            when: lowest.text,
          }),
  };
}

function clockSpan(item: CorpBoardItem, label: string): TimelineSpan | undefined {
  if (item.timing !== 'timed' || item.deadlineMs === null) return undefined;
  return {
    key: item.id,
    label,
    atMs: item.deadlineMs,
    ...(item.startMs === undefined ? {} : { startMs: item.startMs }),
  };
}

function timersTimeline(
  input: StructureChartInput,
  window: TimeWindow
): TimelineChartModel | undefined {
  const { t, now, rows } = input;
  const byKey = new Map(rows.map((row) => [String(row.id), row]));
  const groups = new Map<string, TimelineSpan[]>();
  for (const row of rows) {
    const spans = [
      row.timer ? clockSpan(row.timer, structureStateLabel(row.timer.detail)) : undefined,
      row.fuel ? clockSpan(row.fuel, t('overview.board.fuelRunsOut')) : undefined,
    ].filter((span): span is TimelineSpan => span !== undefined);
    if (spans.length > 0) groups.set(String(row.id), spans);
  }
  const packed = packLanes(groups, window, MAX_LANE_ROWS);
  if (packed.length === 0) return undefined;
  const lanes = packed.slice(0, MAX_LANES);
  const timers = lanes.filter((lane) => byKey.get(lane.key)?.timer !== undefined).length;
  const ahead = lanes.reduce(
    (total, lane) =>
      total + lane.marks.filter((mark) => mark.atMs >= now && mark.atMs <= window.toMs).length,
    0
  );
  const dropped = packed.length - lanes.length;
  return {
    kind: 'timeline',
    ...timelineFrame(input, window),
    lanes: lanes.map((lane) => {
      const row = byKey.get(lane.key);
      const timed = lane.marks.some((mark) => mark.key === row?.timer?.id);
      return {
        key: lane.key,
        label: row?.name ?? lane.key,
        color: timed ? 'structureTimer' : 'structureFuel',
        rows: lane.rows,
        marks: lane.marks,
        ...laneMore(t, lane.hidden),
      };
    }),
    ...(dropped > 0 ? { moreLanes: t(`${C}.timeline.moreLanes`, { count: dropped }) } : {}),
    note: t(`${C}.timeline.note`),
    summary: t(`${C}.timeline.summary`, {
      count: ahead,
      days: windowDays(window, now),
      structures: lanes.length,
      timers,
    }),
  };
}

export function structureCharts(
  input: StructureChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const { t, now, rows } = input;
  const every = fuelBullets(t, rows);
  const lowest = fuelBullets(t, rows, 'lowest');
  const timeline = timersTimeline(input, {
    fromMs: now - 6 * HOUR_MS,
    toMs: now + 7 * DAY_MS,
  });
  const full = timeline ?? every;
  if (!full) return undefined;
  return {
    ...(lowest ? { S: lowest } : {}),
    ...(every ? { M: every, L: every } : {}),
    ...(full ? { F: full } : {}),
  };
}
