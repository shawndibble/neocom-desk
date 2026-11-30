import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { AgendaChartModel, RingChartModel, TimelineChartModel } from '../charts/types';
import type { BoardExtractionSource } from '@/engine/corp/board';
import { chunkCycleTable, moonChunkCharts, type ChunkClock } from './moonChunkCharts';

const NOW = Date.parse('2026-11-30T12:00:00Z');
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;

type Over = Partial<BoardExtractionSource> & { corp?: string; key?: string };

let structureId = 0;
const chunk = (name: string, arrivalHours: number, over: Over = {}): ChunkClock => {
  const { corp, key, ...source } = over;
  structureId += 1;
  return {
    source: {
      structureId,
      subject: name,
      chunkArrivalMs: NOW + arrivalHours * HOUR_MS,
      naturalDecayMs: NOW + (arrivalHours + 3) * HOUR_MS,
      ...source,
    },
    key: key ?? name,
    name,
    ...(corp ? { corp } : {}),
    tone: 'clear',
  };
};

const build = (chunks: ChunkClock[]) => moonChunkCharts({ t, now: NOW, zone: 'UTC', chunks });

describe('Moon extractions at Small', () => {
  it('rings the share of the next drill’s extraction done, counting down to its arrival', () => {
    const ring = build([
      chunk('Athanor', 30 * 24, { extractionStartMs: NOW - 10 * DAY_MS }),
      chunk('Tatara', 24, { extractionStartMs: NOW - 3 * DAY_MS }),
    ])!.S as RingChartModel;
    expect(ring.kind).toBe('ring');
    expect(ring.fraction).toBeCloseTo(0.75);
    expect(ring.centre).toBe('1d');
    expect(ring.color).toBe('moonChunk');
    expect(ring.lines).toEqual(['Tatara', 'widgetCharts.moonChunks.ring.elapsed']);
    expect(ring.time).toEqual({
      subject: 'Tatara',
      kind: 'widgetCharts.moonChunks.timeline.extracting',
      atMs: NOW + DAY_MS,
      startMs: NOW - 3 * DAY_MS,
    });
  });

  it('fills over the last 24 hours when the extraction start is not known', () => {
    const ring = build([chunk('Book drill', 6)])!.S as RingChartModel;
    expect(ring.fraction).toBeCloseTo(0.75);
    expect(ring.lines[1]).toBe('widgetCharts.moonChunks.ring.day');
  });

  it('rings the share of a minable belt’s window gone, counting down to its expiry', () => {
    const ring = build([
      chunk('Tatara', 24, { extractionStartMs: NOW - 3 * DAY_MS }),
      chunk('Athanor', -20, { expiryHours: 24 }),
    ])!.S as RingChartModel;
    expect(ring.fraction).toBeCloseTo(20 / 27);
    expect(ring.centre).toBe('7h');
    expect(ring.lines).toEqual(['Athanor', 'widgetCharts.moonChunks.ring.minable']);
    expect(ring.time).toMatchObject({
      subject: 'Athanor',
      kind: 'widgetCharts.moonChunks.timeline.minable',
      startMs: NOW - 20 * HOUR_MS,
    });
  });

  it('counts a Ready chunk’s window to its belt’s default expiry, not to its auto-fracture', () => {
    const ring = build([chunk('Athanor', -1)])!.S as RingChartModel;
    expect(ring.fraction).toBeCloseTo(1 / 51);
    expect(ring.centre).toBe('2d');
  });
});

describe('Moon extractions at Medium', () => {
  it('lists the chunk times by day, a minable belt by when it expires', () => {
    const agenda = build([chunk('Tatara', 30), chunk('Athanor', -20, { expiryHours: 24 })])!
      .M as AgendaChartModel;
    expect(agenda.days.map((day) => [day.label, day.rows.map((row) => row.label)])).toEqual([
      [
        'widgetCharts.common.timeline.today',
        [
          expect.stringMatching(
            /^widgetCharts\.moonChunks\.agenda\.minable\{"name":"Athanor","time":"19:00"\}$/
          ),
        ],
      ],
      ['widgetCharts.common.timeline.tomorrow', ['Tatara']],
    ]);
    expect(agenda.days[0]!.rows[0]!.clock).toBe('moonChunk');
    expect(agenda.days[0]!.rows[0]!.when).toBe('7h 0m');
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

  const marksOf = (chart: TimelineChartModel) =>
    chart.lanes.map((lane) => lane.marks.map((m) => [m.label, m.startMs, m.atMs, m.color]));
  const EXTRACTING = 'widgetCharts.moonChunks.timeline.extracting';
  const MINABLE = 'widgetCharts.moonChunks.timeline.minable';

  it('draws the drill’s whole life on its lane: extracting to the arrival, then the belt minable to its expiry', () => {
    const chart = timeline([
      chunk('Tatara', 40, { extractionStartMs: NOW - 5 * DAY_MS }),
      chunk('Athanor', -1, { extractionStartMs: NOW - 2 * DAY_MS }),
    ]);
    expect(chart.kind).toBe('timeline');
    expect(chart.lanes.map((lane) => lane.label)).toEqual(['Tatara', 'Athanor']);
    expect(chart.lanes[0]!.color).toBe('moonChunk');
    expect(marksOf(chart)).toEqual([
      [
        [EXTRACTING, NOW - 5 * DAY_MS, NOW + 40 * HOUR_MS, undefined],
        [MINABLE, NOW + 40 * HOUR_MS, NOW + 91 * HOUR_MS, 'success'],
      ],
      [
        [EXTRACTING, NOW - 2 * DAY_MS, NOW - HOUR_MS, undefined],
        [MINABLE, NOW - HOUR_MS, NOW + 50 * HOUR_MS, 'success'],
      ],
    ]);
  });

  it('keeps one lane per refinery: its last belt still minable beside the extraction that started after it', () => {
    const refinery = { structureId: 77, corporation: { id: 9, name: 'Nine', ticker: 'NINE' } };
    const chart = timeline([
      chunk('Athanor', -20, { ...refinery, key: 'last', expiryHours: 24 }),
      chunk('Athanor', 14 * 24 - 10, {
        ...refinery,
        key: 'next',
        extractionStartMs: NOW - 10 * HOUR_MS,
      }),
      ...Array.from({ length: 6 }, (_, i) => chunk(`Drill ${i}`, 30 + i)),
    ]);
    expect(chart.lanes).toHaveLength(7);
    expect(chart.moreLanes).toBeUndefined();
    expect(chart.lanes[0]!.label).toBe('Athanor');
    expect(chart.lanes[0]!.marks.map((m) => [m.label, m.row])).toEqual([
      [MINABLE, 0],
      [EXTRACTING, 1],
      [MINABLE, 0],
    ]);
  });

  it('keeps the lane of a belt that arrived yesterday and auto-fractured, its window drawn across now', () => {
    const chart = timeline([
      chunk('Athanor', -20, { extractionStartMs: NOW - 9 * DAY_MS, expiryHours: 24 }),
    ]);
    expect(marksOf(chart)).toEqual([[[MINABLE, NOW - 20 * HOUR_MS, NOW + 7 * HOUR_MS, 'success']]]);
  });

  it('runs the window to the refinery’s configured expiry, capped at the engine’s most', () => {
    const at = (expiryHours: number) =>
      timeline([chunk('Athanor', -20, { expiryHours })]).lanes[0]!.marks.at(-1)!.atMs;
    expect(at(72)).toBe(NOW + 55 * HOUR_MS);
    expect(at(500)).toBe(NOW + 79 * HOUR_MS);
  });

  it('ends a Fully Mined belt at its mark, and starts its window at a laser fired early', () => {
    const mined = chunk('Athanor', -20, { fullyMinedMs: NOW - 3 * HOUR_MS });
    expect(marksOf(timeline([mined], 'F'))).toEqual([
      [[MINABLE, NOW - 20 * HOUR_MS, NOW - 3 * HOUR_MS, 'success']],
    ]);
    const lasered = chunk('Athanor', -20, { laserFiredMs: NOW - 19 * HOUR_MS });
    expect(timeline([lasered]).lanes[0]!.marks[0]!.atMs).toBe(NOW + 29 * HOUR_MS);
  });

  it('marks an arrival with no known start as a diamond, never an invented bar', () => {
    const [lane] = timeline([chunk('Book drill', 10)], 'F').lanes;
    expect(lane!.marks.map((m) => [m.label, m.startMs])).toEqual([
      ['widgetCharts.moonChunks.timeline.arrives', undefined],
      [MINABLE, NOW + 10 * HOUR_MS],
    ]);
    expect(lane!.rows).toBe(1);
    expect(lane!.marks.map((m) => m.row)).toEqual([0, 0]);
  });

  it('puts the ticker beside a lane when the drills span several corporations', () => {
    const [lane] = timeline([chunk('Tatara', 10, { corp: 'ASHV' })]).lanes;
    expect(lane!.detail).toBe('ASHV');
  });

  it('runs at least two days at Large and a week at Full, to the day the last belt expires', () => {
    const near = [chunk('Tatara', -40, { extractionStartMs: NOW - 9 * DAY_MS })];
    expect(timeline(near, 'L').axis.to).toBe(NOW + 2 * DAY_MS);
    expect(timeline(near, 'F').axis.to).toBe(NOW + 7 * DAY_MS);
    const far = [chunk('Tatara', 20 * 24, { extractionStartMs: NOW - DAY_MS })];
    expect(timeline(far, 'L').axis.to).toBe(Date.parse('2026-12-23T00:00:00Z'));
  });

  it('caps the lanes and counts the rest', () => {
    const many = Array.from({ length: 9 }, (_, i) => chunk(`Drill ${i}`, 10 + i));
    const chart = timeline(many);
    expect(chart.lanes).toHaveLength(7);
    expect(chart.moreLanes).toBe('widgetCharts.moonChunks.timeline.moreLanes{"count":2}');
    expect(timeline(many, 'F').lanes).toHaveLength(9);
  });
});

describe('the table under the timeline', () => {
  it('gives each drill’s Ready, auto-fracture and belt expiry in EVE time, and how far its extraction has run', () => {
    const table = chunkCycleTable(t, NOW, [
      chunk('Tatara', 24, { extractionStartMs: NOW - 3 * DAY_MS }),
      chunk('Book drill', 6, { expiryHours: 24 }),
    ]);
    expect(table.columns.map((c) => c.key)).toEqual([
      'drill',
      'arrives',
      'fracture',
      'expires',
      'cycle',
    ]);
    expect(table.rows[0]!.cells).toEqual([
      'Tatara',
      expect.stringMatching(/Dec 1.*12:00/),
      expect.stringMatching(/Dec 1.*15:00/),
      expect.stringMatching(/Dec 3.*15:00/),
      'widgetCharts.moonChunks.below.cycle{"percent":75,"days":4}',
    ]);
    expect(table.rows[1]!.cells[3]).toEqual(expect.stringMatching(/Dec 1.*21:00/));
    expect(table.rows[1]!.cells[4]).toBe('widgetCharts.moonChunks.below.noStart');
  });

  it('gives a Fully Mined belt’s mark as its end', () => {
    const table = chunkCycleTable(t, NOW, [
      chunk('Athanor', -20, { fullyMinedMs: NOW - 3 * HOUR_MS }),
    ]);
    expect(table.rows[0]!.cells[3]).toEqual(
      expect.stringMatching(
        /^widgetCharts\.moonChunks\.below\.fullyMined\{"time":".*Nov 30.*09:00"\}$/
      )
    );
  });

  it('adds the corporation column when the drills span several', () => {
    const table = chunkCycleTable(t, NOW, [chunk('Tatara', 24, { corp: 'ASHV' })]);
    expect(table.columns.map((c) => c.key)).toEqual([
      'drill',
      'corp',
      'arrives',
      'fracture',
      'expires',
      'cycle',
    ]);
  });
});

it('draws nothing with no chunk to show', () => {
  expect(build([])).toBeUndefined();
});
