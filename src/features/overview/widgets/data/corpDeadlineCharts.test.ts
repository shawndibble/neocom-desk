import { describe, expect, it } from 'vitest';
import type { CorpBoardItem } from '@/engine/corp/board';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { AgendaChartModel, RingChartModel, TimelineChartModel } from '../charts/types';
import { corpDeadlineCharts } from './corpDeadlineCharts';

const NOW = Date.parse('2026-11-30T12:00:00Z');
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;

function item(
  id: string,
  kind: CorpBoardItem['kind'],
  hours: number | null,
  over: Partial<CorpBoardItem> = {}
): CorpBoardItem {
  return {
    id,
    kind,
    subject: id,
    detail: '',
    deadlineMs: hours === null ? null : NOW + hours * HOUR_MS,
    remainingMs: hours === null ? null : hours * HOUR_MS,
    timing: hours === null ? 'passed' : 'timed',
    severity: hours === null ? 'critical' : 'clear',
    typeId: null,
    withinStaleWindow: false,
    ...over,
  };
}

const build = (items: CorpBoardItem[]) =>
  corpDeadlineCharts({
    t,
    now: NOW,
    zone: 'UTC',
    items,
    labelOf: (i) => i.subject,
    whatOf: (i) => `what ${i.id}`,
    whenOf: (i) => `when ${i.id}`,
  });

describe('Due soon at Small', () => {
  it('rings the next deadline in its clock kind, filling over its last 24 hours', () => {
    const ring = build([
      item('Dry', 'structureFuel', null),
      item('Keep', 'structureTimer', 6),
      item('Home', 'structureFuel', 30),
    ])!.S as RingChartModel;
    expect(ring.color).toBe('structureTimer');
    expect(ring.fraction).toBeCloseTo(0.75);
    expect(ring.centre).toBe('6h');
    expect(ring.lines[1]).toBe('overview.widgets.comingUp.chart.ring.day');
  });

  it('draws no ring when nothing is ahead', () => {
    expect(build([item('Dry', 'structureFuel', null)])?.S).toBeUndefined();
  });
});

describe('Due soon at Medium', () => {
  it('lists every clock by day in its clock kind, a dry one under today', () => {
    const agenda = build([
      item('Dry', 'structureFuel', null),
      item('Raid', 'sovRaid', 2),
      item('Hub', 'sovHubFuel', 30),
    ])!.M as AgendaChartModel;
    expect(
      agenda.days.map((day) => [day.label, day.rows.map((r) => [r.label, r.when, r.clock])])
    ).toEqual([
      [
        'overview.widgets.chart.timeline.today',
        [
          ['Dry · what Dry', 'when Dry', 'structureFuel'],
          ['Raid · what Raid', 'when Raid', 'skyhookRaid'],
        ],
      ],
      [
        'overview.widgets.chart.timeline.tomorrow',
        [['Hub · what Hub', 'when Hub', 'structureFuel']],
      ],
    ]);
  });
});

describe('Due soon at Large and Full', () => {
  const timeline = (items: CorpBoardItem[], size: 'L' | 'F' = 'L') =>
    build(items)![size] as TimelineChartModel;

  it('draws a lane per clock kind, soonest first, every clock a diamond at its deadline', () => {
    const chart = timeline([
      item('Keep', 'structureTimer', 20),
      item('Athanor', 'moonExtraction', 5, { detail: 'arrival' }),
      item('Home', 'structureFuel', 40),
    ]);
    expect(chart.lanes.map((l) => [l.key, l.color, l.label])).toEqual([
      ['moonExtraction', 'moonChunk', 'overview.widgets.corpDeadlines.chart.lane.moonExtraction'],
      [
        'structureTimer',
        'structureTimer',
        'overview.widgets.corpDeadlines.chart.lane.structureTimer',
      ],
      ['structureFuel', 'structureFuel', 'overview.widgets.corpDeadlines.chart.lane.structureFuel'],
    ]);
    expect(chart.lanes[0]!.marks[0]).toMatchObject({ atMs: NOW + 5 * HOUR_MS });
    expect(chart.lanes.flatMap((l) => l.marks).every((m) => m.startMs === undefined)).toBe(true);
  });

  it('runs at least two days at Large and a week at Full, capped at a week and two', () => {
    const near = [item('Keep', 'structureTimer', 3)];
    expect(timeline(near, 'L').axis.to).toBe(NOW + 2 * DAY_MS);
    expect(timeline(near, 'F').axis.to).toBe(NOW + 7 * DAY_MS);
    const far = [item('Keep', 'structureTimer', 3), item('Home', 'structureFuel', 40 * 24)];
    expect(timeline(far, 'L').axis.to).toBe(NOW + 7 * DAY_MS);
    expect(timeline(far, 'F').axis.to).toBe(NOW + 14 * DAY_MS);
  });

  it('counts the clocks past the window in its note, and a dry one it cannot place', () => {
    const chart = timeline([
      item('Dry', 'structureFuel', null),
      item('Keep', 'structureTimer', 3),
      item('Home', 'structureFuel', 40 * 24),
    ]);
    expect(chart.note).toContain('overview.widgets.corpDeadlines.chart.timeline.later{"count":2}');
  });

  it('keeps the agenda at Large when nothing falls in the window', () => {
    const chart = build([item('Home', 'structureFuel', 40 * 24)])!.L;
    expect(chart?.kind).toBe('agenda');
  });
});

it('draws nothing with no clock', () => {
  expect(build([])).toBeUndefined();
});
