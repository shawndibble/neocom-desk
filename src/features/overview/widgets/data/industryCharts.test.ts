import { describe, expect, it } from 'vitest';
import type { IndustryJob } from '@/esi/endpoints';
import { HOUR_MS } from '@/lib/age';
import type { HBarsChartModel } from '../charts/types';
import { industryJobCharts, type SlotPools } from './industryCharts';

const NOW = Date.UTC(2026, 10, 29, 12);
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;
const iso = (ms: number) => new Date(ms).toISOString();

const job = (id: number, activity: number, startHours: number | null, endHours: number) =>
  ({
    job_id: id,
    activity_id: activity,
    start_date: startHours === null ? undefined : iso(NOW + startHours * HOUR_MS),
    end_date: iso(NOW + endHours * HOUR_MS),
  }) as IndustryJob;

const pools: SlotPools = {
  manufacturing: { open: 3, max: 5 },
  science: { open: 2, max: 3 },
  reaction: { open: 1, max: 1 },
};

const bars = (rows: number): HBarsChartModel => ({
  kind: 'hbars',
  rows: Array.from({ length: rows }, (_, i) => ({
    key: String(i),
    label: `Job ${i}`,
    share: 0.5,
    text: '1h',
  })),
  note: 'NOTE',
  summary: 'SUMMARY',
});

const jobs = [job(1, 1, -5, -1), job(2, 1, -2, 6), job(3, 4, -10, 30), job(4, 1, null, 8)];

const charts = (patch: Partial<Parameters<typeof industryJobCharts>[0]> = {}) =>
  industryJobCharts({
    t,
    now: NOW,
    zone: 'UTC',
    jobs,
    jobLabel: (j) => `job ${j.job_id}`,
    pools,
    bars: bars(3),
    ...patch,
  })!;

describe('industryJobCharts', () => {
  it('stacks the Character’s slots in use against free at Small, naming jobs ready to deliver', () => {
    const small = charts().S;
    if (small?.kind !== 'stack') throw new Error('stack');
    expect(small.parts.map((part) => [part.key, part.value])).toEqual([
      ['running', 3],
      ['free', 6],
    ]);
    expect(small.note).toContain('overview.widgets.industry.chart.slots.ready{"count":1}');
  });

  it('has no Small slot bar when the slot skills are unknown', () => {
    expect(charts({ pools: undefined }).S).toBeUndefined();
  });

  it('draws the progress bars at Medium, saying when the Table holds more', () => {
    expect(charts().M).toMatchObject({
      kind: 'hbars',
      note: 'overview.widgets.industry.chart.bars.note',
    });
    const cut = charts({ bars: bars(8) }).M;
    if (cut?.kind !== 'hbars') throw new Error('hbars');
    expect(cut.rows).toHaveLength(6);
    expect(cut.note).toBe(
      'overview.widgets.industry.chart.bars.note overview.widgets.industry.chart.bars.moreInTable{"shown":6,"count":8}'
    );
  });

  it('draws a lane per slot pool at Large with its free slots, a job with no start as a diamond', () => {
    const large = charts().L;
    if (large?.kind !== 'timeline') throw new Error('timeline');
    expect(large.lanes.map((lane) => [lane.key, lane.color, lane.marks.length])).toEqual([
      ['manufacturing', 'industryJob', 3],
      ['science', 's2', 1],
      ['reaction', 's3', 0],
    ]);
    expect(large.lanes[2]!.detail).toBe('overview.widgets.industry.chart.lanes.free{"count":1}');
    const marks = large.lanes[0]!.marks;
    expect(marks.find((mark) => mark.key === '4')!.startMs).toBeUndefined();
    expect(marks.find((mark) => mark.key === '2')!.startMs).toBe(NOW - 2 * HOUR_MS);
    expect(large.summary).toContain('overview.widgets.industry.chart.pool.free{"count":6}');
  });

  it('splits Full into a lane per activity, coloured by its slot pool', () => {
    const full = charts().F;
    if (full?.kind !== 'timeline') throw new Error('timeline');
    expect(full.lanes.map((lane) => [lane.label, lane.color])).toEqual([
      ['industry.activity.manufacturing{"id":1}', 'industryJob'],
      ['industry.activity.materialEfficiencyResearch{"id":4}', 's2'],
    ]);
  });

  it('leaves out an activity whose jobs all fall before the Full window', () => {
    const full = charts({ jobs: [...jobs, job(9, 5, -100, -60)] }).F;
    if (full?.kind !== 'timeline') throw new Error('timeline');
    expect(full.lanes).toHaveLength(2);
  });

  it('draws no charts with no jobs and no slots', () => {
    expect(
      industryJobCharts({
        t,
        now: NOW,
        zone: 'UTC',
        jobs: [],
        jobLabel: () => '',
        pools: undefined,
        bars: null,
      })
    ).toBeUndefined();
  });
});
