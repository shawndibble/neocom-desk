import { describe, expect, it } from 'vitest';
import { HOUR_MS } from '@/lib/age';
import type { BulletChartModel, RingChartModel, TimelineChartModel } from '../charts/types';
import { jumpTimerCharts, type JumpClock } from './jumpTimerCharts';

const NOW = Date.UTC(2026, 10, 30, 8, 0);
const t = (key: string, options?: Record<string, unknown>) =>
  options && Object.keys(options).length ? `${key}${JSON.stringify(options)}` : key;
const clock = { t, now: NOW, zone: 'UTC' as const };

const CLONE: JumpClock = {
  key: 'clone',
  label: 'Clone jump',
  endsAt: NOW + 15 * HOUR_MS,
  startsAt: NOW - 4 * HOUR_MS,
};
const FATIGUE: JumpClock = {
  key: 'fatigue',
  label: 'Jump fatigue',
  endsAt: NOW + 2 * HOUR_MS,
  startsAt: NOW - 2 * HOUR_MS,
};

describe('jumpTimerCharts', () => {
  it('draws nothing when no timer is running', () => {
    expect(jumpTimerCharts({ ...clock, running: [], idle: ['Clone jump ready'] })).toBeUndefined();
  });

  it('rings the timer that ends last at Small, as the share of its cooldown passed', () => {
    const charts = jumpTimerCharts({ ...clock, running: [FATIGUE, CLONE], idle: [] })!;
    const ring = charts.S as RingChartModel;
    expect(ring.kind).toBe('ring');
    expect(ring.fraction).toBeCloseTo(4 / 19);
    expect(ring.centre).toBe('15h');
    expect(ring.lines[0]).toBe('Clone jump');
    expect(ring.lines[1]).toContain('ring.elapsed');
  });

  it('falls back to the last 24 hours when a timer has no known start', () => {
    const ring = jumpTimerCharts({
      ...clock,
      running: [{ ...CLONE, startsAt: undefined }],
      idle: [],
    })!.S as RingChartModel;
    expect(ring.fraction).toBeCloseTo(9 / 24);
    expect(ring.lines[1]).toContain('ring.day');
  });

  it('draws a bullet per running timer at Medium, time left against its whole cooldown', () => {
    const bullets = jumpTimerCharts({
      ...clock,
      running: [CLONE, FATIGUE],
      idle: [],
    })!.M as BulletChartModel;
    expect(bullets.kind).toBe('bullet');
    expect(bullets.rows.map((r) => [r.label, r.value, r.max])).toEqual([
      ['Jump fatigue', 2, 4],
      ['Clone jump', 15, 19],
    ]);
  });

  it('names the idle timer in the note', () => {
    const bullets = jumpTimerCharts({ ...clock, running: [FATIGUE], idle: ['Clone jump ready'] })!
      .M as BulletChartModel;
    expect(bullets.note).toContain('Clone jump ready');
  });

  it('lays each running timer on a timeline lane from its start at Large and Full', () => {
    const charts = jumpTimerCharts({ ...clock, running: [CLONE, FATIGUE], idle: [] })!;
    for (const size of ['L', 'F'] as const) {
      const timeline = charts[size] as TimelineChartModel;
      expect(timeline.kind).toBe('timeline');
      expect(timeline.lanes.map((l) => l.label)).toEqual(['Jump fatigue', 'Clone jump']);
      expect(timeline.lanes[1]!.marks[0]).toMatchObject({
        startMs: NOW - 4 * HOUR_MS,
        atMs: NOW + 15 * HOUR_MS,
      });
      expect(timeline.axis.from).toBeLessThanOrEqual(NOW - 4 * HOUR_MS);
      expect(timeline.axis.to).toBeGreaterThanOrEqual(NOW + 15 * HOUR_MS);
    }
  });
});
