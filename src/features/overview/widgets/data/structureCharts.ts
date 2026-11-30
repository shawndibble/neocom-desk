import type { CorpBoardItem } from '@/engine/corp/board';
import { spanInWindow, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import { structureStateLabel } from '@/features/corp/boardSources';
import { structureWhen } from '@/features/corp/structures/structureRows';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { BulletChartModel, BulletRow, ChartModel, TimelineChartModel } from '../charts/types';
import { BULLET_ROWS } from '../charts/sizing';
import type { WidgetSize } from '../kinds';
import { joinNotes, sizeLadder } from './builderKit';
import { entityLanes, type EntityLane, type FrameClock } from './timelineFrame';

const STRUCTURES = 'overview.widgets.chart.structures';
export const STARBASES = 'overview.widgets.chart.starbases';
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
  copy: string,
  rows: readonly StructureChartRow[],
  only?: 'lowest'
): BulletChartModel | undefined {
  const all = rows.flatMap((row) => fuelRow(t, row) ?? []).sort((a, b) => a.value - b.value);
  const bullets = all.slice(0, only === 'lowest' ? 1 : BULLET_ROWS);
  if (bullets.length === 0) return undefined;
  const low = all.filter((row) => row.value < FUEL_TARGET_DAYS).length;
  const lowest = bullets[0]!;
  const cut = only === undefined && all.length > bullets.length;
  return {
    kind: 'bullet',
    rows: bullets,
    note: joinNotes(
      t(`${copy}.bullet.note`, { max: FUEL_MAX_DAYS, target: FUEL_TARGET_DAYS }),
      cut && t(`${copy}.bullet.moreInTable`, { shown: bullets.length, count: all.length })
    ),
    summary:
      only === 'lowest'
        ? t(`${copy}.bullet.lowest`, { name: lowest.label, when: lowest.text })
        : t(`${copy}.bullet.summary`, {
            count: all.length,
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

interface StructureLane extends EntityLane {
  timer: boolean;
  firstMs: number;
}

function structureLane(
  t: FrameClock['t'],
  row: StructureChartRow,
  window: TimeWindow
): StructureLane | undefined {
  const timer = row.timer && clockSpan(row.timer, structureStateLabel(row.timer.detail));
  const fuel = row.fuel && clockSpan(row.fuel, t('overview.board.fuelRunsOut'));
  const spans = [timer, fuel].filter(
    (span): span is TimelineSpan => span !== undefined && spanInWindow(span, window)
  );
  if (spans.length === 0) return undefined;
  const timed = spans.some((span) => span === timer);
  return {
    key: String(row.id),
    label: row.name,
    spans,
    color: timed ? 'structureTimer' : 'structureFuel',
    timer: timed,
    firstMs: Math.min(...spans.map((span) => span.atMs)),
  };
}

function timersTimeline(
  input: StructureChartInput,
  copy: string,
  window: TimeWindow
): TimelineChartModel | undefined {
  const { t, rows } = input;
  const lanes = rows
    .flatMap((row) => structureLane(t, row, window) ?? [])
    .sort((a, b) => a.firstMs - b.firstMs);
  if (lanes.length === 0) return undefined;
  return entityLanes(input, window, {
    lanes,
    maxLanes: MAX_LANES,
    maxRows: MAX_LANE_ROWS,
    color: 'structureFuel',
    note: t(`${copy}.timeline.note`),
    moreLanes: (count) => t(`${copy}.timeline.moreLanes`, { count }),
    summary: ({ ahead, shown, days }) =>
      t(`${copy}.timeline.summary`, {
        count: ahead,
        days,
        structures: shown,
        timers: lanes.slice(0, shown).filter((lane) => lane.timer).length,
      }),
  });
}

export function structureCharts(
  input: StructureChartInput,
  copy = STRUCTURES
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const { t, now, rows } = input;
  const every = fuelBullets(t, copy, rows);
  const lowest = fuelBullets(t, copy, rows, 'lowest');
  const timeline = timersTimeline(input, copy, {
    fromMs: now - 6 * HOUR_MS,
    toMs: now + 7 * DAY_MS,
  });
  const full = timeline ?? every;
  if (!full) return undefined;
  return sizeLadder({ S: lowest, M: every, L: every, F: full });
}
