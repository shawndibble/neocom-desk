import { spanProgress, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/lib/age';
import { countdownLead, formatCountdown } from '@/lib/duration';
import type { ColonyStorageFill } from '@/engine/pi/colonyPins';
import type { Translate } from '@/lib/translate';
import { KIND_LABEL } from '@/features/character/calendarKindLabels';
import type { ColonyProgramSpan } from '../../data/boardData';
import type {
  BulletChartModel,
  BulletRow,
  ChartModel,
  MultiplesChartModel,
  MultiplesPanel,
  RingChartModel,
  TimelineChartModel,
} from '../charts/types';
import { BULLET_ROWS } from '../charts/sizing';
import type { WidgetSize } from '../kinds';
import { joinNotes, sizeLadder, UNKNOWN } from './builderKit';
import { entityLanes, type FrameClock } from './timelineFrame';

const C = 'widgetCharts.common.planetary';
const SOON_MS = 12 * HOUR_MS;
const MAX_LANE_ROWS = 2;
const FULL_PANELS = 12;
const STORAGE_WARN = 0.9;

export interface PlanetaryChartColony {
  key: string;
  name: string;
  kind: 'running' | 'expired' | 'idle';
  state: string;
  programs: readonly ColonyProgramSpan[] | undefined;
  storage?: ColonyStorageFill;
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
  const leftMs = next.program.endMs - now;
  const left = remainingText(leftMs);
  return {
    kind: 'ring',
    fraction,
    color: leftMs < SOON_MS ? 'warning' : 'planetExtraction',
    centre: countdownLead(leftMs / 1000),
    lines: [next.colony.name, t(`${C}.ring.elapsed`)],
    time: {
      subject: next.colony.name,
      kind: t(KIND_LABEL.planetExtraction),
      atMs: next.program.endMs,
      startMs: next.program.startMs,
    },
    summary: t(`${C}.ring.summary`, {
      name: next.colony.name,
      left,
      percent: Math.floor(fraction * 100),
    }),
  };
}

function stateRow(colony: PlanetaryChartColony, text: string, expired: boolean): BulletRow {
  return {
    key: colony.key,
    label: colony.name,
    value: 0,
    max: 1,
    color: expired ? 'warning' : 'neutral',
    text,
  };
}

function bulletRow(
  t: PlanetaryChartInput['t'],
  colony: PlanetaryChartColony,
  now: number
): BulletRow | undefined {
  if (colony.kind !== 'running') {
    return stateRow(colony, colony.state, colony.kind === 'expired');
  }
  const program = soonestLive(colony, now);
  if (!program) return stateRow(colony, t('overview.widgets.planetary.state.stopped'), true);
  if (!hasStart(program)) return undefined;
  const left = program.endMs - now;
  return {
    key: colony.key,
    label: colony.name,
    value: left,
    max: program.endMs - program.startMs,
    color: left < SOON_MS ? 'warning' : 'planetExtraction',
    text: remainingText(left),
  };
}

function bullets({ t, now, colonies }: PlanetaryChartInput): BulletChartModel | undefined {
  const rows: BulletRow[] = [];
  for (const colony of colonies) {
    const row = bulletRow(t, colony, now);
    if (!row) return undefined;
    rows.push(row);
  }
  if (rows.length === 0) return undefined;
  const shown = rows.slice(0, BULLET_ROWS);
  const running = colonies.filter((colony) => colony.kind === 'running');
  return {
    kind: 'bullet',
    rows: shown,
    note: joinNotes(
      t(`${C}.bullet.note`),
      rows.length > shown.length &&
        t(`${C}.bullet.moreInTable`, { shown: shown.length, count: rows.length })
    ),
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
  const endsInWindow = (colony: PlanetaryChartColony) => {
    const program = soonestLive(colony, now);
    return program !== undefined && program.endMs <= window.toMs;
  };
  return entityLanes(input, window, {
    lanes: colonies.map((colony) => ({
      key: colony.key,
      label: colony.name,
      spans: programSpans(colony, (count) => t(`${C}.lanes.extractors`, { count })),
      color: colony.kind === 'expired' ? 'warning' : 'planetExtraction',
      ...(colony.kind === 'running' ? {} : { detail: colony.state }),
    })),
    maxLanes,
    maxRows: MAX_LANE_ROWS,
    color: 'planetExtraction',
    note: t(`${C}.lanes.note`),
    moreLanes: (count) => t(`${C}.lanes.moreColonies`, { count }),
    summary: ({ shown, days }) =>
      t(`${C}.lanes.summary`, {
        count: colonies.slice(0, shown).filter(endsInWindow).length,
        colonies: shown,
        days,
      }),
  });
}

export const storageFraction = (storage: ColonyStorageFill): number | null =>
  storage.capacityM3 > 0 ? storage.usedM3 / storage.capacityM3 : null;

export function storageText(t: Translate, storage: ColonyStorageFill | undefined): string {
  if (!storage) return UNKNOWN;
  const fraction = storageFraction(storage);
  return fraction === null
    ? t('overview.widgets.planetary.storage.none')
    : t('overview.widgets.planetary.storage.percent', { percent: Math.floor(fraction * 100) });
}

function storageRow(t: Translate, colony: PlanetaryChartColony): BulletRow {
  const fraction = colony.storage ? storageFraction(colony.storage) : null;
  return {
    key: 'storage',
    label: t(`${C}.multiples.storage`),
    value: fraction ?? 0,
    max: 1,
    ...(fraction === null ? {} : { target: STORAGE_WARN }),
    color: fraction !== null && fraction >= STORAGE_WARN ? 'warning' : 'neutral',
    text: storageText(t, colony.storage),
  };
}

function programRow(
  t: Translate,
  colony: PlanetaryChartColony,
  now: number,
  axisMs: number
): BulletRow {
  const label = t(`${C}.multiples.extractor`);
  const program = colony.kind === 'running' ? soonestLive(colony, now) : undefined;
  if (!program) {
    const stopped = colony.kind !== 'idle';
    return {
      key: 'program',
      label,
      value: 0,
      max: axisMs,
      color: stopped ? 'warning' : 'neutral',
      text: stopped ? t('overview.widgets.planetary.state.stopped') : colony.state,
    };
  }
  const left = program.endMs - now;
  return {
    key: 'program',
    label,
    value: left,
    max: axisMs,
    color: left < SOON_MS ? 'warning' : 'planetExtraction',
    text: remainingText(left),
  };
}

function multiples({ t, now, colonies }: PlanetaryChartInput): MultiplesChartModel | undefined {
  if (colonies.length === 0 || colonies.every((colony) => colony.storage === undefined)) {
    return undefined;
  }
  const longest = Math.max(
    0,
    ...colonies.map((colony) => (soonestLive(colony, now)?.endMs ?? now) - now)
  );
  const days = Math.max(1, Math.ceil(longest / DAY_MS));
  const panels: MultiplesPanel[] = colonies.map((colony) => ({
    key: colony.key,
    title: colony.name,
    rows: [programRow(t, colony, now, days * DAY_MS), storageRow(t, colony)],
  }));
  const shown = panels.slice(0, FULL_PANELS);
  return {
    kind: 'multiples',
    panels: shown,
    note: joinNotes(
      t(`${C}.multiples.note`, { count: days, target: STORAGE_WARN * 100 }),
      panels.length > shown.length &&
        t(`${C}.bullet.moreInTable`, { shown: shown.length, count: panels.length })
    ),
    summary: t(`${C}.multiples.summary`, {
      count: panels.length,
      list: panels
        .map((panel) =>
          t(`${C}.multiples.item`, {
            name: panel.title,
            program: panel.rows[0].text,
            storage: panel.rows[1].text,
          })
        )
        .join('; '),
    }),
  };
}

export function planetaryCharts(
  input: PlanetaryChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const { now } = input;
  return sizeLadder({
    S: ring(input),
    M: bullets(input),
    L: lanes(input, { fromMs: now - DAY_MS, toMs: now + 3 * DAY_MS }, 7),
    F: multiples(input) ?? lanes(input, { fromMs: now - DAY_MS, toMs: now + 7 * DAY_MS }, 12),
  });
}
