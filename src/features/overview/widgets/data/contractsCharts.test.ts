import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { AgendaChartModel, RingChartModel, TimelineChartModel } from '../charts/types';
import { contractsCharts, type ContractChartRow } from './contractsCharts';

const NOW = Date.UTC(2026, 10, 30, 8, 0);
const t = (key: string, options?: Record<string, unknown>) =>
  options && Object.keys(options).length ? `${key}${JSON.stringify(options)}` : key;
const clock = { t, now: NOW, zone: 'UTC' as const };

const row = (
  key: string,
  hours: number,
  over: Partial<ContractChartRow> = {}
): ContractChartRow => ({
  key,
  name: `Contract ${key}`,
  status: 'Outstanding',
  atMs: NOW + hours * HOUR_MS,
  startMs: NOW - 2 * DAY_MS,
  overdue: hours <= 0,
  tone: 'clear',
  ...over,
});

describe('contractsCharts', () => {
  it('draws nothing with no contract on a clock', () => {
    expect(contractsCharts({ ...clock, rows: [] })).toBeUndefined();
  });

  it('rings the soonest contract not yet overdue at Small, as the share of its run passed', () => {
    const charts = contractsCharts({
      ...clock,
      rows: [row('late', -3), row('a', 48, { startMs: NOW - 48 * HOUR_MS }), row('b', 100)],
    })!;
    const ring = charts.S as RingChartModel;
    expect(ring.kind).toBe('ring');
    expect(ring.color).toBe('contractExpiry');
    expect(ring.fraction).toBeCloseTo(0.5);
    expect(ring.lines[0]).toBe('Contract a');
    expect(ring.note).toContain('"count":1');
  });

  it('lists contracts by day at Medium with the overdue ones today', () => {
    const agenda = contractsCharts({
      ...clock,
      rows: [row('a', 30), row('late', -3, { tone: 'critical' })],
    })!.M as AgendaChartModel;
    expect(agenda.kind).toBe('agenda');
    expect(agenda.days.map((d) => d.rows.map((r) => r.key))).toEqual([['late'], ['a']]);
    expect(agenda.days[0]!.rows[0]).toMatchObject({ tone: 'critical', clock: 'contractExpiry' });
  });

  it('draws a lane per contract from issue or acceptance to its deadline at Large and Full', () => {
    const charts = contractsCharts({ ...clock, rows: [row('b', 100), row('a', 20)] })!;
    for (const size of ['L', 'F'] as const) {
      const timeline = charts[size] as TimelineChartModel;
      expect(timeline.kind).toBe('timeline');
      expect(timeline.lanes.map((l) => [l.label, l.detail])).toEqual([
        ['Contract a', 'Outstanding'],
        ['Contract b', 'Outstanding'],
      ]);
      expect(timeline.lanes[0]!.marks[0]).toMatchObject({
        startMs: NOW - 2 * DAY_MS,
        atMs: NOW + 20 * HOUR_MS,
      });
    }
  });

  it('says how many overdue hauls fall before the timeline starts', () => {
    const timeline = contractsCharts({
      ...clock,
      rows: [row('a', 20), row('late', -30, { status: 'Overdue' })],
    })!.L as TimelineChartModel;
    expect(timeline.lanes.map((l) => l.key)).toEqual(['a']);
    expect(timeline.note).toContain('timeline.overdue');
  });

  it('caps the lanes and counts the rest', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(`c${i}`, 10 + i));
    const large = contractsCharts({ ...clock, rows })!.L as TimelineChartModel;
    expect(large.lanes).toHaveLength(7);
    expect(large.moreLanes).toContain('"count":5');
    const full = contractsCharts({ ...clock, rows })!.F as TimelineChartModel;
    expect(full.lanes).toHaveLength(10);
  });
});
