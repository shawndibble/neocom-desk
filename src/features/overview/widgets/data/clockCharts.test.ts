import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import { clockRing, kindLanes } from './clockCharts';
import { L_SPEC, type FrameClock } from './timelineFrame';

const t: Translate = (key, opts) => (opts ? `${key} ${JSON.stringify(opts)}` : key);
const NOW = Date.UTC(2026, 10, 30, 8, 0);
const clock: FrameClock = { t, now: NOW, zone: 'UTC' };
const span = (key: string, hours: number) => ({ key, label: key, atMs: NOW + hours * HOUR_MS });

describe('clockRing', () => {
  it('fills over the last day for a clock with no start, in the common wording', () => {
    const ring = clockRing(clock, {
      atMs: NOW + 6 * HOUR_MS,
      subject: 'Efa',
      kind: 'Fuel',
      color: 'structureFuel',
    });
    expect(ring.fraction).toBeCloseTo(0.75);
    expect(ring.lines).toEqual(['Fuel', 'widgetCharts.common.clockRing.day']);
    expect(ring.summary).toContain('widgetCharts.common.clockRing.summary.day');
  });

  it('is the share of its run done when the clock has a start', () => {
    const ring = clockRing(clock, {
      atMs: NOW + 3 * DAY_MS,
      startMs: NOW - DAY_MS,
      subject: 'Efa',
      kind: 'Job',
      color: 'corpJob',
    });
    expect(ring.fraction).toBeCloseTo(0.25);
    expect(ring.lines[1]).toBe('widgetCharts.common.clockRing.elapsed');
    expect(ring.time).toEqual({
      atMs: NOW + 3 * DAY_MS,
      startMs: NOW - DAY_MS,
      subject: 'Efa',
      kind: 'Job',
    });
  });
});

describe('kindLanes', () => {
  const kinds = (lanes: { key: string; spans: ReturnType<typeof span>[] }[]) => ({
    lanes,
    label: (kind: string) => `label ${kind}`,
    color: () => 's1' as const,
    moreLanes: (count: number) => `+${count}`,
    note: () => 'note',
    summary: ({ ahead, lanes: shown }: { ahead: number; lanes: number }) => `${ahead}/${shown}`,
  });

  it('draws a lane per kind in the given order, capped, and counts the rest', () => {
    const lanes = Array.from({ length: 9 }, (_, i) => ({
      key: `k${i}`,
      spans: [span(`s${i}`, i + 1)],
    }));
    const chart = kindLanes(clock, L_SPEC, kinds(lanes.reverse()))!;
    expect(chart.lanes.map((lane) => lane.key)).toEqual(['k8', 'k7', 'k6', 'k5', 'k4', 'k3', 'k2']);
    expect(chart.lanes[0]!.label).toBe('label k8');
    expect(chart.moreLanes).toBe('+2');
    expect(chart.summary).toBe('7/7');
  });

  it('stops at the cap and draws nothing when no clock falls inside it', () => {
    expect(
      kindLanes(
        clock,
        { ...L_SPEC, capMs: DAY_MS },
        kinds([{ key: 'fuel', spans: [span('f', 300)] }])
      )
    ).toBeUndefined();
  });
});
