import { describe, expect, it } from 'vitest';
import type { CorpBoardItem } from '@/engine/corp/board';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { structureCharts, type StructureChartRow } from './structureCharts';

const NOW = Date.UTC(2026, 10, 29, 12);
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;

const clock = (id: string, kind: CorpBoardItem['kind'], inMs: number): CorpBoardItem => ({
  id,
  kind,
  subject: id,
  detail: 'armor_reinforce',
  deadlineMs: NOW + inMs,
  remainingMs: inMs,
  timing: 'timed',
  severity: 'clear',
  typeId: null,
  withinStaleWindow: false,
});

const row = (id: number, fuelDays: number, timerHours?: number): StructureChartRow => ({
  id,
  name: `Structure ${id}`,
  fuel: clock(`fuel:${id}`, 'structureFuel', fuelDays * DAY_MS),
  timer:
    timerHours === undefined
      ? undefined
      : clock(`timer:${id}`, 'structureTimer', timerHours * HOUR_MS),
});

const charts = (rows: StructureChartRow[]) => structureCharts({ t, now: NOW, zone: 'UTC', rows })!;

describe('structureCharts', () => {
  it('draws the Full timeline through the shared lanes, soonest first, timer lanes in their colour', () => {
    const full = charts([row(1, 20), row(2, 3), row(3, 60, 9)]).F;
    if (full?.kind !== 'timeline') throw new Error('timeline');
    expect(full.lanes.map((lane) => [lane.label, lane.color, lane.marks.length])).toEqual([
      ['Structure 3', 'structureTimer', 1],
      ['Structure 2', 'structureFuel', 1],
    ]);
    expect(full.moreLanes).toBeUndefined();
    expect(full.summary).toBe(
      'overview.widgets.chart.structures.timeline.summary{"count":2,"days":7,"structures":2,"timers":1}'
    );
  });

  it('caps the Full lanes at ten and names the rest', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(i + 1, 1 + i * 0.25));
    const full = charts(rows).F;
    if (full?.kind !== 'timeline') throw new Error('timeline');
    expect(full.lanes).toHaveLength(10);
    expect(full.moreLanes).toBe('overview.widgets.chart.structures.timeline.moreLanes{"count":2}');
  });

  it('shows six fuel bullets and says the Table lists the rest', () => {
    const rows = Array.from({ length: 8 }, (_, i) => row(i + 1, 10 + i));
    const medium = charts(rows).M;
    if (medium?.kind !== 'bullet') throw new Error('bullet');
    expect(medium.rows).toHaveLength(6);
    expect(medium.note).toContain(
      'overview.widgets.chart.structures.bullet.moreInTable{"shown":6,"count":8}'
    );
    expect(medium.summary).toContain('"count":8');
  });

  it('adds no cut note when every bullet fits', () => {
    const medium = charts([row(1, 10), row(2, 12)]).M;
    expect(medium?.note).not.toContain('moreInTable');
  });
});
