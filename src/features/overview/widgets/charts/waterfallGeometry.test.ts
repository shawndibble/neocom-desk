import { describe, expect, it } from 'vitest';
import { waterfallBaseline, waterfallGeometry } from './waterfallGeometry';
import type { WaterfallChartModel } from './types';

const step = (key: string, delta: number) => ({ key, label: key, delta, text: String(delta) });

const model = (deltas: number[], end = deltas.reduce((a, b) => a + b, 0)): WaterfallChartModel => ({
  kind: 'waterfall',
  steps: deltas.map((d, i) => step(`s${i}`, d)),
  end: { label: 'Net', value: end, text: String(end) },
  summary: '',
});

describe('waterfallGeometry', () => {
  it('floats each step from the running total, starting at zero, and draws the net from zero', () => {
    const { bars, axis, connectors, baseline } = waterfallGeometry(model([50, 30, -40]));
    expect(axis).toBe(0);
    expect(baseline).toBeNull();
    expect(bars.map((b) => b.kind)).toEqual(['up', 'up', 'down', 'total']);
    expect(bars[0]).toMatchObject({ bottom: 0, size: 62.5, below: false });
    expect(bars[1]).toMatchObject({ bottom: 62.5, size: 37.5, below: false });
    expect(bars[2]).toMatchObject({ bottom: 50, size: 50, below: true });
    expect(bars[3]).toMatchObject({ bottom: 0, size: 50, below: false });
    expect(connectors).toEqual([62.5, 100, 50]);
  });

  it('joins each bar to the next at its running total, the first at the first bar top', () => {
    const { bars, connectors } = waterfallGeometry(model([30, -10]));
    expect(connectors).toHaveLength(2);
    expect(connectors[0]).toBeCloseTo(bars[0]!.bottom + bars[0]!.size);
  });

  it('puts the zero line inside the plot when the running total goes negative', () => {
    const { bars, axis, connectors } = waterfallGeometry(model([40, -80, 20]));
    expect(axis).toBe(50);
    expect(bars[0]).toMatchObject({ bottom: 50, size: 50 });
    expect(bars[1]).toMatchObject({ bottom: 0, size: 100, below: true });
    expect(bars[2]).toMatchObject({ bottom: 0, size: 25, kind: 'up' });
    expect(bars[3]).toMatchObject({ bottom: 25, size: 25, kind: 'total', below: true });
    expect(connectors).toEqual([100, 0, 25]);
  });

  it('draws the end as given even when it does not match the steps', () => {
    const { bars } = waterfallGeometry(model([100, -50], 80));
    expect(bars[2]).toMatchObject({ bottom: 0, size: 80 });
  });

  it('keeps a zero step visible as a sliver', () => {
    const { bars } = waterfallGeometry(model([100, 0]));
    expect(bars[1]!.size).toBeGreaterThan(0);
    expect(bars[1]!.bottom + bars[1]!.size).toBeLessThanOrEqual(100);
  });

  it('draws nothing when every value is zero', () => {
    const { bars } = waterfallGeometry(model([0, 0]));
    expect(bars.every((b) => b.size === 0)).toBe(true);
  });
});

const bridge = (start: number, deltas: number[], baseline?: number): WaterfallChartModel => {
  const end = deltas.reduce((a, b) => a + b, start);
  return {
    ...model(deltas, end),
    start: { label: 'Start', value: start, text: String(start) },
    end: { label: 'Now', value: end, text: String(end) },
    ...(baseline === undefined ? {} : { baseline: { value: baseline, text: `from ${baseline}` } }),
  };
};

describe('waterfallBaseline', () => {
  it('picks a round value about half the flow below the lowest total', () => {
    expect(waterfallBaseline(bridge(2.8e9, [1.4e9, 0.62e9, -0.88e9]))).toBe(1e9);
    expect(waterfallBaseline(bridge(2.8e9, [0.7e9, -0.3e9, 0.05e9]))).toBe(2.4e9);
  });

  it('measures from the lowest running total, not the start', () => {
    expect(waterfallBaseline(bridge(1000, [-400, 100]))).toBe(400);
  });

  it('asks for no baseline without a start, when a total reaches zero, or when it would round to zero', () => {
    expect(waterfallBaseline(model([100, -50]))).toBeNull();
    expect(waterfallBaseline(bridge(100, [-150, 20]))).toBeNull();
    expect(waterfallBaseline(bridge(100, [900]))).toBeNull();
    expect(waterfallBaseline(bridge(500, [0]))).toBeNull();
  });
});

describe('waterfallGeometry with a start and a baseline', () => {
  it('draws the start and end from the baseline and floats the steps from the start', () => {
    const { bars, axis, connectors, baseline } = waterfallGeometry(bridge(300, [100, -50], 200));
    expect(axis).toBe(0);
    expect(baseline).toBe('from 200');
    expect(bars.map((b) => [b.key, b.kind, b.cut])).toEqual([
      ['start', 'total', true],
      ['s0', 'up', false],
      ['s1', 'down', false],
      ['end', 'total', true],
    ]);
    expect(bars[0]).toMatchObject({ bottom: 0, size: 50 });
    expect(bars[1]).toMatchObject({ bottom: 50, size: 50 });
    expect(bars[2]).toMatchObject({ bottom: 75, size: 25, below: true });
    expect(bars[3]).toMatchObject({ bottom: 0, size: 75 });
    expect(connectors).toEqual([50, 100, 75]);
  });

  it('joins the start bar to the first step at the start balance', () => {
    const { bars, connectors } = waterfallGeometry(bridge(300, [100, -50], 200));
    expect(connectors).toHaveLength(bars.length - 1);
    expect(connectors[0]).toBeCloseTo(bars[0]!.bottom + bars[0]!.size);
  });

  it('measures from zero with a start but no baseline, cutting nothing', () => {
    const { bars, baseline } = waterfallGeometry(bridge(300, [100]));
    expect(baseline).toBeNull();
    expect(bars[0]).toMatchObject({ bottom: 0, size: 75, cut: false });
  });

  it('ignores a baseline that is not below every total, falling back to zero', () => {
    for (const value of [350, 0, -10]) {
      const { bars, axis, baseline } = waterfallGeometry(bridge(300, [100, -50], value));
      expect(baseline).toBeNull();
      expect(axis).toBe(0);
      expect(bars.every((b) => !b.cut)).toBe(true);
      expect(bars[0]).toMatchObject({ bottom: 0, size: 75 });
    }
  });
});
