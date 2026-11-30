import { parseInstant } from '@/engine/esiInstant';
import { spanInWindow, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import type { IndustryJob } from '@/esi/endpoints';
import {
  JOB_SLOT_CATEGORIES,
  jobSlotCategory,
  type JobSlotCategory,
} from '@/engine/industry/jobSlots';
import { activityI18nKey, isJobDone } from '@/features/industry/jobs';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { IndustryCharacterSlots } from '../../data/boardData';
import type {
  ChartColor,
  ChartModel,
  ChartTone,
  HBarsChartModel,
  RingChartModel,
  StackChartModel,
  TimelineChartModel,
} from '../charts/types';
import { hbarRows } from '../charts/sizing';
import type { WidgetSize } from '../kinds';
import { count, joinNotes, sizeLadder } from './builderKit';
import type { Translate } from '@/lib/translate';
import { entityLanes, type EntityLane, type EntityTrack, type FrameClock } from './timelineFrame';

const C = 'overview.widgets.industry.chart';
const MAX_LANE_ROWS = 3;

export interface SlotRow {
  row: IndustryCharacterSlots;
  free: number;
  max: number;
  pools: SlotPools;
}

interface LanesInput extends FrameClock {
  rows: readonly SlotRow[];
  jobs: readonly IndustryJob[];
  jobLabel: (job: IndustryJob) => string;
}

interface CharacterJobs extends SlotRow {
  jobs: IndustryJob[];
  running: boolean;
}

function characterJobs(input: LanesInput): CharacterJobs[] | undefined {
  const byId = new Map(input.jobs.map((job) => [job.job_id, job]));
  const characters: CharacterJobs[] = [];
  for (const slot of input.rows) {
    if (!slot.row.jobIds) return undefined;
    const jobs = slot.row.jobIds.flatMap((id) => byId.get(id) ?? []);
    characters.push({ ...slot, jobs, running: jobs.some((job) => !isJobDone(job, input.now)) });
  }
  return characters.sort((a, b) => Number(a.running) - Number(b.running) || b.free - a.free);
}

const notRunning = (characters: readonly CharacterJobs[]) =>
  characters.filter((character) => !character.running).length;

function ring(
  t: LanesInput['t'],
  characters: readonly CharacterJobs[]
): RingChartModel | undefined {
  const max = characters.reduce((sum, c) => sum + c.max, 0);
  if (max === 0) return undefined;
  const busy = characters.reduce((sum, c) => sum + c.max - c.free, 0);
  const count = notRunning(characters);
  return {
    kind: 'ring',
    fraction: busy / max,
    color: 'industryJob',
    centre: `${busy}/${max}`,
    lines: [t(`${C}.ring.inUse`), t(`${C}.ring.noJobs`, { count })],
    summary: t(`${C}.ring.summary`, { busy, max, count }),
  };
}

function spanOf(job: IndustryJob, label: string): TimelineSpan {
  const startMs = parseInstant(job.start_date);
  return {
    key: String(job.job_id),
    label,
    atMs: parseInstant(job.end_date) ?? Number.NaN,
    ...(startMs === null ? {} : { startMs }),
  };
}

type CharacterLane = (input: LanesInput, character: CharacterJobs) => EntityLane;

const jobSpans = ({ jobLabel }: LanesInput, jobs: readonly IndustryJob[]) =>
  jobs.map((job) => spanOf(job, jobLabel(job)));

const characterLane: CharacterLane = (input, { row, free, running, jobs }) => ({
  key: String(row.characterId),
  label: row.characterName,
  spans: jobSpans(input, jobs),
  detail: input.t(running ? `${C}.lanes.free` : `${C}.lanes.freeNoJobs`, { count: free }),
});

const poolsLane: CharacterLane = (input, character) => {
  if (!character.running) return characterLane(input, character);
  const { t } = input;
  const { row, jobs, pools } = character;
  const [first, ...rest]: EntityTrack[] = JOB_SLOT_CATEGORIES.map((category) => ({
    key: `${row.characterId}:${category}`,
    color: POOL_COLOR[category],
    spans: jobSpans(
      input,
      jobs.filter((job) => jobSlotCategory(job.activity_id) === category)
    ),
    detail: t(`${C}.lanes.poolFree`, {
      pool: t(POOL_LABEL[category]),
      count: pools[category].open,
    }),
  }));
  return { ...first!, label: row.characterName, tracks: rest };
};

function lanes(
  input: LanesInput,
  characters: readonly CharacterJobs[],
  window: TimeWindow,
  maxLanes: number,
  { laneOf, note }: { laneOf: CharacterLane; note: string }
): TimelineChartModel {
  const { t } = input;
  return entityLanes(input, window, {
    lanes: characters.map((character) => laneOf(input, character)),
    maxLanes,
    maxRows: MAX_LANE_ROWS,
    color: 'industryJob',
    note: t(note),
    moreLanes: (count) => t(`${C}.lanes.moreCharacters`, { count }),
    summary: ({ ahead, shown, days }) =>
      joinNotes(
        t(`${C}.lanes.summary`, { count: ahead, days }),
        t(`${C}.lanes.characters`, { count: shown, idle: notRunning(characters) })
      ),
  });
}

export function industryLaneCharts(
  input: LanesInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const characters = characterJobs(input);
  if (!characters) return undefined;
  const { t, now } = input;
  return sizeLadder({
    S: ring(t, characters),
    L: lanes(input, characters, { fromMs: now - 12 * HOUR_MS, toMs: now + 2 * DAY_MS }, 7, {
      laneOf: characterLane,
      note: `${C}.lanes.note`,
    }),
    F: lanes(input, characters, { fromMs: now - DAY_MS, toMs: now + 7 * DAY_MS }, 12, {
      laneOf: poolsLane,
      note: `${C}.lanes.notePools`,
    }),
  });
}

export type SlotPools = Record<JobSlotCategory, { open: number; max: number }>;

interface JobChartsInput extends FrameClock {
  jobs: readonly IndustryJob[];
  jobLabel: (job: IndustryJob) => string;
  pools: SlotPools | undefined;
  bars: HBarsChartModel | null;
}

const POOL_COLOR: Record<JobSlotCategory, ChartTone> = {
  manufacturing: 'industryJob',
  science: 's2',
  reaction: 's3',
};

const POOL_LABEL: Record<JobSlotCategory, string> = {
  manufacturing: 'overview.widgets.industry.col.manufacturing',
  science: 'overview.widgets.industry.col.science',
  reaction: 'overview.widgets.industry.col.reactions',
};

const BAR_ROWS = hbarRows('M');

function slotStack({ t, now, jobs, pools }: JobChartsInput): StackChartModel | undefined {
  if (!pools) return undefined;
  const all = JOB_SLOT_CATEGORIES.map((category) => pools[category]);
  const max = all.reduce((total, pool) => total + pool.max, 0);
  if (max === 0) return undefined;
  const free = all.reduce((total, pool) => total + pool.open, 0);
  const busy = max - free;
  const ready = jobs.filter((job) => isJobDone(job, now)).length;
  const part = (key: 'running' | 'free', value: number, color: ChartColor) => ({
    key,
    label: t(`${C}.slots.${key}`),
    value,
    text: count(value),
    color,
  });
  const readyNote = ready > 0 && t(`${C}.slots.ready`, { count: ready });
  return {
    kind: 'stack',
    parts: [part('running', busy, 'accent'), part('free', free, 'neutral')],
    note: joinNotes(t(`${C}.slots.note`, { max }), readyNote),
    summary: joinNotes(t(`${C}.slots.summary`, { busy, max, free }), readyNote),
  };
}

function progressBars({ t, bars }: JobChartsInput): HBarsChartModel | undefined {
  if (!bars) return undefined;
  const shown = bars.rows.slice(0, BAR_ROWS);
  const cut =
    bars.rows.length > shown.length &&
    t(`${C}.bars.moreInTable`, { shown: shown.length, count: bars.rows.length });
  return { ...bars, rows: shown, note: joinNotes(t(`${C}.bars.note`), cut) };
}

type LaneBy = 'pool' | 'activity';

interface JobLane extends EntityLane {
  category: JobSlotCategory | null;
  order: number;
}

function laneOf(t: Translate, job: IndustryJob, by: LaneBy): Omit<JobLane, 'spans'> {
  const category = jobSlotCategory(job.activity_id);
  const order = category ? JOB_SLOT_CATEGORIES.indexOf(category) : JOB_SLOT_CATEGORIES.length;
  const color = category ? POOL_COLOR[category] : 'neutral';
  if (by === 'pool' && category) {
    return { key: category, label: t(POOL_LABEL[category]), category, order, color };
  }
  return {
    key: `activity:${job.activity_id}`,
    label: t(activityI18nKey(job.activity_id), { id: job.activity_id }),
    category,
    order,
    color,
  };
}

function poolLanes(t: Translate, pools: SlotPools): JobLane[] {
  return JOB_SLOT_CATEGORIES.map((category, order) => ({
    key: category,
    label: t(POOL_LABEL[category]),
    spans: [],
    color: POOL_COLOR[category],
    category,
    order,
    detail: t(`${C}.lanes.free`, { count: pools[category].open }),
  }));
}

function jobLanes(input: JobChartsInput, by: LaneBy): JobLane[] {
  const { t, jobs, jobLabel, pools } = input;
  const lanes = new Map<string, JobLane>(
    by === 'pool' && pools ? poolLanes(t, pools).map((lane) => [lane.key, lane]) : []
  );
  for (const job of jobs) {
    const fresh = laneOf(t, job, by);
    const lane = lanes.get(fresh.key) ?? { ...fresh, spans: [] };
    lanes.set(fresh.key, { ...lane, spans: [...lane.spans, spanOf(job, jobLabel(job))] });
  }
  return [...lanes.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

function jobTimeline(
  input: JobChartsInput,
  by: LaneBy,
  window: TimeWindow,
  maxLanes: number
): TimelineChartModel | undefined {
  const { t, pools } = input;
  const lanes = jobLanes(input, by).filter(
    (lane) => lane.detail !== undefined || lane.spans.some((span) => spanInWindow(span, window))
  );
  if (lanes.length === 0) return undefined;
  const free = pools
    ? JOB_SLOT_CATEGORIES.reduce((total, category) => total + pools[category].open, 0)
    : undefined;
  return entityLanes(input, window, {
    lanes,
    maxLanes,
    maxRows: MAX_LANE_ROWS,
    color: 'industryJob',
    note: t(`${C}.${by}.note`),
    moreLanes: (count) => t(`${C}.${by}.more`, { count }),
    summary: ({ ahead, days }) =>
      joinNotes(
        t(`${C}.lanes.summary`, { count: ahead, days }),
        free !== undefined && t(`${C}.pool.free`, { count: free })
      ),
  });
}

export function industryJobCharts(
  input: JobChartsInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const { now } = input;
  return sizeLadder({
    S: slotStack(input),
    M: progressBars(input),
    L: jobTimeline(input, 'pool', { fromMs: now - 12 * HOUR_MS, toMs: now + 2 * DAY_MS }, 7),
    F: jobTimeline(input, 'activity', { fromMs: now - DAY_MS, toMs: now + 7 * DAY_MS }, 12),
  });
}
