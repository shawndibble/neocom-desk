import { describe, expect, it } from 'vitest';
import { HOUR_MS } from '@/lib/age';
import type { AgendaChartModel, RingChartModel, TimelineChartModel } from '../charts/types';
import { mercenaryDenCharts, type DenChartRow } from './mercenaryDenCharts';

const NOW = Date.UTC(2026, 10, 30, 8, 0);
const t = (key: string, options?: Record<string, unknown>) =>
  options && Object.keys(options).length ? `${key}${JSON.stringify(options)}` : key;
const clock = { t, now: NOW, zone: 'UTC' as const };

const den = (
  key: string,
  planet: string,
  hours: number[],
  reinforcedHours?: number
): DenChartRow => ({
  key,
  planet,
  detail: 'Running',
  clocks: [
    ...(reinforcedHours === undefined
      ? []
      : [
          {
            key: `${key}:r`,
            event: 'Reinforcement ends',
            atMs: NOW + reinforcedHours * HOUR_MS,
            severity: 'critical' as const,
          },
        ]),
    ...hours.map((h, i) => ({
      key: `${key}:${i}`,
      event: 'Operation expires',
      atMs: NOW + h * HOUR_MS,
      severity: 'watch' as const,
    })),
  ],
});

describe('mercenaryDenCharts', () => {
  it('draws nothing when no den has a clock', () => {
    expect(mercenaryDenCharts({ ...clock, dens: [den('a', 'Efa VII', [])] })).toBeUndefined();
  });

  it('rings a reinforced den before a sooner operation, filling over its last day', () => {
    const ring = mercenaryDenCharts({
      ...clock,
      dens: [den('a', 'Efa VII', [2]), den('b', 'Efa IV', [], 18)],
    })!.S as RingChartModel;
    expect(ring.kind).toBe('ring');
    expect(ring.color).toBe('mercenaryDen');
    expect(ring.fraction).toBeCloseTo(6 / 24);
    expect(ring.centre).toBe('18h');
    expect(ring.lines[0]).toBe('Efa IV');
  });

  it('lists every den clock by day at Medium, soonest first', () => {
    const agenda = mercenaryDenCharts({
      ...clock,
      dens: [den('a', 'Efa VII', [30, 2]), den('b', 'Efa IV', [], 18)],
    })!.M as AgendaChartModel;
    expect(agenda.kind).toBe('agenda');
    expect(agenda.days.flatMap((d) => d.rows.map((r) => r.label))).toEqual([
      'Efa VII · Operation expires',
      'Efa IV · Reinforcement ends',
      'Efa VII · Operation expires',
    ]);
    expect(agenda.days.flatMap((d) => d.rows.map((r) => r.tone))).toEqual([
      'watch',
      'critical',
      'watch',
    ]);
  });

  it('draws a lane per den with its clocks as diamonds at Large and Full', () => {
    const charts = mercenaryDenCharts({
      ...clock,
      dens: [den('a', 'Efa VII', [40]), den('b', 'Efa IV', [5]), den('c', 'Idle', [])],
    })!;
    for (const size of ['L', 'F'] as const) {
      const timeline = charts[size] as TimelineChartModel;
      expect(timeline.kind).toBe('timeline');
      expect(timeline.lanes.map((l) => l.label)).toEqual(['Efa IV', 'Efa VII']);
      expect(timeline.lanes[0]!.detail).toBe('Running');
      expect(timeline.lanes[0]!.marks[0]!.startMs).toBeUndefined();
    }
  });

  it('caps the lanes and says how many dens are left out', () => {
    const dens = Array.from({ length: 9 }, (_, i) => den(`d${i}`, `Planet ${i}`, [i + 1]));
    const large = mercenaryDenCharts({ ...clock, dens })!.L as TimelineChartModel;
    expect(large.lanes).toHaveLength(7);
    expect(large.moreLanes).toContain('"count":2');
  });
});
