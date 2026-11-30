import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { AgendaChartModel, RingChartModel, TimelineChartModel } from '../charts/types';
import { chunkCycleTable, moonChunkCharts, type ChunkClock } from './moonChunkCharts';

const NOW = Date.parse('2026-11-30T12:00:00Z');
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;

const chunk = (key: string, arrivalHours: number, over: Partial<ChunkClock> = {}): ChunkClock => ({
  key,
  name: key,
  arrivalMs: NOW + arrivalHours * HOUR_MS,
  decayMs: NOW + (arrivalHours + 3) * HOUR_MS,
  tone: 'clear',
  ...over,
});

const build = (chunks: ChunkClock[]) => moonChunkCharts({ t, now: NOW, zone: 'UTC', chunks });

describe('Moon extractions at Small', () => {
  it('rings the share of the next drill’s extraction done, counting down to its arrival', () => {
    const ring = build([
      chunk('Athanor', 30 * 24, { startMs: NOW - 10 * DAY_MS }),
      chunk('Tatara', 24, { startMs: NOW - 3 * DAY_MS }),
    ])!.S as RingChartModel;
    expect(ring.kind).toBe('ring');
    expect(ring.fraction).toBeCloseTo(0.75);
    expect(ring.centre).toBe('1d');
    expect(ring.color).toBe('moonChunk');
    expect(ring.lines).toEqual(['Tatara', 'overview.widgets.moonChunks.chart.ring.elapsed']);
  });

  it('fills over the last 24 hours when the extraction start is not known', () => {
    const ring = build([chunk('Book drill', 6)])!.S as RingChartModel;
    expect(ring.fraction).toBeCloseTo(0.75);
    expect(ring.lines[1]).toBe('overview.widgets.moonChunks.chart.ring.day');
  });

  it('rings the Ready window gone when every chunk has already arrived', () => {
    const ring = build([chunk('Athanor', -1)])!.S as RingChartModel;
    expect(ring.fraction).toBeCloseTo(1 / 3);
    expect(ring.centre).toBe('2h');
    expect(ring.lines[1]).toBe('overview.widgets.moonChunks.chart.ring.ready');
  });
});

describe('Moon extractions at Medium', () => {
  it('lists the chunk times by day, an arrived chunk by its auto-fracture', () => {
    const agenda = build([chunk('Tatara', 30), chunk('Athanor', -1)])!.M as AgendaChartModel;
    expect(agenda.days.map((day) => [day.label, day.rows.map((row) => row.label)])).toEqual([
      [
        'overview.widgets.chart.timeline.today',
        ['overview.widgets.moonChunks.chart.agenda.ready{"name":"Athanor"}'],
      ],
      ['overview.widgets.chart.timeline.tomorrow', ['Tatara']],
    ]);
    expect(agenda.days[0]!.rows[0]!.clock).toBe('moonChunk');
    expect(agenda.days[1]!.rows[0]!.when).toBe('1d 6h');
  });

  it('names the corporation on a row when the drills span several', () => {
    const agenda = build([chunk('Tatara', 30, { corp: 'ASHV' })])!.M as AgendaChartModel;
    expect(agenda.days[0]!.rows[0]!.label).toBe('ASHV · Tatara');
  });
});

describe('Moon extractions at Large and Full', () => {
  const timeline = (chunks: ChunkClock[], size: 'L' | 'F' = 'L') =>
    build(chunks)![size] as TimelineChartModel;

  it('draws a lane per refinery: the drill as a bar to its arrival, an arrived chunk’s auto-fracture as a diamond', () => {
    const chart = timeline([
      chunk('Tatara', 40, { startMs: NOW - 5 * DAY_MS }),
      chunk('Athanor', -1, { startMs: NOW - 2 * DAY_MS }),
    ]);
    expect(chart.kind).toBe('timeline');
    expect(chart.lanes.map((lane) => lane.label)).toEqual(['Athanor', 'Tatara']);
    expect(chart.lanes[0]!.color).toBe('moonChunk');
    expect(chart.lanes.map((lane) => lane.marks.map((m) => [m.label, m.startMs, m.atMs]))).toEqual([
      [['overview.widgets.moonChunks.chart.timeline.autoFracture', undefined, NOW + 2 * HOUR_MS]],
      [
        [
          'overview.widgets.moonChunks.chart.timeline.extracting',
          NOW - 5 * DAY_MS,
          NOW + 40 * HOUR_MS,
        ],
      ],
    ]);
  });

  it('marks an arrival with no known start as a diamond, never an invented bar', () => {
    const [lane] = timeline([chunk('Book drill', 10)]).lanes;
    expect(lane!.marks.every((m) => m.startMs === undefined)).toBe(true);
    expect(lane!.marks[0]!.label).toBe('overview.widgets.moonChunks.chart.timeline.arrives');
  });

  it('puts the ticker beside a lane when the drills span several corporations', () => {
    const [lane] = timeline([chunk('Tatara', 10, { corp: 'ASHV' })]).lanes;
    expect(lane!.detail).toBe('ASHV');
  });

  it('runs at least two days at Large and a week at Full, to the day of the last chunk time', () => {
    const near = [chunk('Tatara', 4, { startMs: NOW - DAY_MS })];
    expect(timeline(near, 'L').axis.to).toBe(NOW + 2 * DAY_MS);
    expect(timeline(near, 'F').axis.to).toBe(NOW + 7 * DAY_MS);
    const far = [chunk('Tatara', 20 * 24, { startMs: NOW - DAY_MS })];
    expect(timeline(far, 'L').axis.to).toBe(Date.parse('2026-12-21T00:00:00Z'));
  });

  it('caps the lanes and counts the rest', () => {
    const many = Array.from({ length: 9 }, (_, i) => chunk(`Drill ${i}`, 10 + i));
    const chart = timeline(many);
    expect(chart.lanes).toHaveLength(7);
    expect(chart.moreLanes).toBe('overview.widgets.moonChunks.chart.timeline.moreLanes{"count":2}');
    expect(timeline(many, 'F').lanes).toHaveLength(9);
  });
});

describe('the table under the timeline', () => {
  it('gives each drill’s EVE times and how far its extraction has run', () => {
    const table = chunkCycleTable(t, NOW, [
      chunk('Tatara', 24, { startMs: NOW - 3 * DAY_MS }),
      chunk('Book drill', 6),
    ]);
    expect(table.columns.map((c) => c.key)).toEqual(['drill', 'arrives', 'fracture', 'cycle']);
    expect(table.rows[0]!.cells).toEqual([
      'Tatara',
      expect.stringMatching(/Dec 1.*12:00/),
      expect.stringMatching(/Dec 1.*15:00/),
      'overview.widgets.moonChunks.chart.below.cycle{"percent":75,"days":4}',
    ]);
    expect(table.rows[1]!.cells[3]).toBe('overview.widgets.moonChunks.chart.below.noStart');
  });

  it('adds the corporation column when the drills span several', () => {
    const table = chunkCycleTable(t, NOW, [chunk('Tatara', 24, { corp: 'ASHV' })]);
    expect(table.columns.map((c) => c.key)).toEqual([
      'drill',
      'corp',
      'arrives',
      'fracture',
      'cycle',
    ]);
  });
});

it('draws nothing with no chunk to show', () => {
  expect(build([])).toBeUndefined();
});
