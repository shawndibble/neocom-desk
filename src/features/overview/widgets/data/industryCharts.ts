import { packLane, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import type { IndustryJob } from '@/esi/endpoints';
import { isJobDone } from '@/features/industry/jobs';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { ChartModel, RingChartModel, TimelineChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { laneMore, timelineFrame, windowDays, type FrameClock } from './timelineFrame';

const C = 'overview.widgets.industry.chart';
const MAX_LANE_ROWS = 3;

export interface SlotCharacter {
  characterId: number;
  characterName: string;
  free: number;
  max: number;
  jobIds: readonly number[];
}

interface LanesInput extends FrameClock {
  characters: readonly SlotCharacter[];
  jobs: ReadonlyMap<number, IndustryJob>;
  jobLabel: (job: IndustryJob) => string;
}

function ring({ t, now, characters, jobs }: LanesInput): RingChartModel | undefined {
  const max = characters.reduce((sum, c) => sum + c.max, 0);
  if (max === 0) return undefined;
  const busy = characters.reduce((sum, c) => sum + Math.max(0, c.max - c.free), 0);
  const idle = idleCount(characters, jobs, now);
  return {
    kind: 'ring',
    fraction: busy / max,
    color: 'industryJob',
    centre: `${busy}/${max}`,
    lines: [t(`${C}.ring.inUse`), t(`${C}.ring.idle`, { count: idle })],
    summary: t(`${C}.ring.summary`, { busy, max, count: idle }),
  };
}

const isIdle = (character: SlotCharacter, jobs: ReadonlyMap<number, IndustryJob>, now: number) =>
  !character.jobIds.some((id) => {
    const job = jobs.get(id);
    return job !== undefined && !isJobDone(job, now);
  });

const idleCount = (
  characters: readonly SlotCharacter[],
  jobs: ReadonlyMap<number, IndustryJob>,
  now: number
) => characters.filter((character) => isIdle(character, jobs, now)).length;

function lanes(input: LanesInput, window: TimeWindow, maxLanes: number): TimelineChartModel {
  const { t, now, characters, jobs, jobLabel } = input;
  const spansOf = (character: SlotCharacter): TimelineSpan[] =>
    character.jobIds.flatMap((id) => {
      const job = jobs.get(id);
      if (!job) return [];
      const startMs = Date.parse(job.start_date);
      return [
        {
          key: String(id),
          label: jobLabel(job),
          atMs: Date.parse(job.end_date),
          ...(Number.isFinite(startMs) ? { startMs } : {}),
        },
      ];
    });
  const idle = new Set(characters.filter((c) => isIdle(c, jobs, now)));
  const ordered = [...characters].sort(
    (a, b) => Number(idle.has(b)) - Number(idle.has(a)) || b.free - a.free
  );
  const shown = ordered.slice(0, maxLanes).map((character) => ({
    character,
    packed: packLane(spansOf(character), window, MAX_LANE_ROWS),
  }));
  const dropped = ordered.length - shown.length;
  const ahead = shown.reduce(
    (sum, { packed }) => sum + packed.marks.filter((mark) => mark.atMs >= now).length,
    0
  );
  return {
    kind: 'timeline',
    ...timelineFrame(input, window),
    lanes: shown.map(({ character, packed }) => ({
      key: String(character.characterId),
      label: character.characterName,
      color: 'industryJob',
      rows: packed.rows,
      marks: packed.marks,
      detail: t(`${C}.lanes.free`, { count: character.free }),
      ...laneMore(t, packed.hidden),
    })),
    ...(dropped > 0 ? { moreLanes: t(`${C}.lanes.moreCharacters`, { count: dropped }) } : {}),
    note: t(`${C}.lanes.note`),
    summary: t(`${C}.lanes.summary`, {
      count: ahead,
      days: windowDays(window, now),
      lanes: shown.length,
      idle: idle.size,
    }),
  };
}

export function industryLaneCharts(input: LanesInput): Partial<Record<WidgetSize, ChartModel>> {
  const { now } = input;
  const small = ring(input);
  return {
    ...(small ? { S: small } : {}),
    L: lanes(input, { fromMs: now - 12 * HOUR_MS, toMs: now + 2 * DAY_MS }, 7),
    F: lanes(input, { fromMs: now - DAY_MS, toMs: now + 7 * DAY_MS }, 12),
  };
}
