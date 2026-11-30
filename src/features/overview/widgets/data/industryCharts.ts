import { parseInstant } from '@/engine/esiInstant';
import { packLane, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import type { IndustryJob } from '@/esi/endpoints';
import { isJobDone } from '@/features/industry/jobs';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { IndustryCharacterSlots } from '../../data/boardData';
import type { ChartModel, RingChartModel, TimelineChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { laneMore, timelineFrame, windowDays, type FrameClock } from './timelineFrame';

const C = 'overview.widgets.industry.chart';
const MAX_LANE_ROWS = 3;

export interface SlotRow {
  row: IndustryCharacterSlots;
  free: number;
  max: number;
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

function lanes(
  input: LanesInput,
  characters: readonly CharacterJobs[],
  window: TimeWindow,
  maxLanes: number
): TimelineChartModel {
  const { t, now, jobLabel } = input;
  const shown = characters.slice(0, maxLanes).map((character) => ({
    character,
    packed: packLane(
      character.jobs.map((job) => spanOf(job, jobLabel(job))),
      window,
      MAX_LANE_ROWS
    ),
  }));
  const dropped = characters.length - shown.length;
  const ahead = shown.reduce(
    (sum, { packed }) =>
      sum + packed.marks.filter((mark) => mark.atMs >= now && mark.atMs <= window.toMs).length,
    0
  );
  return {
    kind: 'timeline',
    ...timelineFrame(input, window),
    lanes: shown.map(({ character: { row, free, running }, packed }) => ({
      key: String(row.characterId),
      label: row.characterName,
      color: 'industryJob',
      rows: packed.rows,
      marks: packed.marks,
      detail: t(running ? `${C}.lanes.free` : `${C}.lanes.freeNoJobs`, { count: free }),
      ...laneMore(t, packed.hidden),
    })),
    ...(dropped > 0 ? { moreLanes: t(`${C}.lanes.moreCharacters`, { count: dropped }) } : {}),
    note: t(`${C}.lanes.note`),
    summary: [
      t(`${C}.lanes.summary`, { count: ahead, days: windowDays(window, now) }),
      t(`${C}.lanes.characters`, { count: shown.length, idle: notRunning(characters) }),
    ].join(' '),
  };
}

export function industryLaneCharts(
  input: LanesInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const characters = characterJobs(input);
  if (!characters) return undefined;
  const { t, now } = input;
  const small = ring(t, characters);
  return {
    ...(small ? { S: small } : {}),
    L: lanes(input, characters, { fromMs: now - 12 * HOUR_MS, toMs: now + 2 * DAY_MS }, 7),
    F: lanes(input, characters, { fromMs: now - DAY_MS, toMs: now + 7 * DAY_MS }, 12),
  };
}
