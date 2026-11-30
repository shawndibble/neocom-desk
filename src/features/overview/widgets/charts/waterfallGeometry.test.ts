import { describe, expect, it } from 'vitest';
import { foldSteps, waterfallGeometry, WATERFALL_MAX_STEPS } from './waterfallGeometry';
import type { WaterfallChartModel } from './types';

const step = (key: string, delta: number) => ({ key, label: key, delta, text: String(delta) });

const model = (
  start: number,
  deltas: number[],
  end = start + deltas.reduce((a, b) => a + b, 0)
): WaterfallChartModel => ({
  kind: 'waterfall',
  start: { label: 'Start', value: start, text: String(start) },
  steps: deltas.map((d, i) => step(`s${i}`, d)),
  end: { label: 'End', value: end, text: String(end) },
  summary: '',
});

describe('waterfallGeometry', () => {
  it('draws the totals from zero and floats each step from the running total', () => {
    const { bars, zero, connectors } = waterfallGeometry(model(50, [30, -40]));
    expect(zero).toBe(0);
    expect(bars.map((b) => b.kind)).toEqual(['total', 'up', 'down', 'total']);
    expect(bars[0]).toMatchObject({ bottom: 0, size: 62.5, below: false });
    expect(bars[1]).toMatchObject({ bottom: 62.5, size: 37.5, below: false });
    expect(bars[2]).toMatchObject({ bottom: 50, size: 50, below: true });
    expect(bars[3]).toMatchObject({ bottom: 0, size: 50, below: false });
    expect(connectors).toEqual([62.5, 100, 50]);
  });

  it('puts the zero line inside the plot when the running total goes negative', () => {
    const { bars, zero, connectors } = waterfallGeometry(model(40, [-80, 20]));
    expect(zero).toBe(50);
    expect(bars[0]).toMatchObject({ bottom: 50, size: 50 });
    expect(bars[1]).toMatchObject({ bottom: 0, size: 100, below: true });
    expect(bars[2]).toMatchObject({ bottom: 0, size: 25, kind: 'up' });
    expect(bars[3]).toMatchObject({ bottom: 25, size: 25, kind: 'total', below: true });
    expect(connectors).toEqual([100, 0, 25]);
  });

  it('draws the end as given even when it does not match the steps', () => {
    const { bars } = waterfallGeometry(model(100, [-50], 80));
    expect(bars[2]).toMatchObject({ bottom: 0, size: 80 });
  });

  it('keeps a zero step visible as a sliver', () => {
    const { bars } = waterfallGeometry(model(100, [0]));
    expect(bars[1]!.size).toBeGreaterThan(0);
    expect(bars[1]!.bottom + bars[1]!.size).toBeLessThanOrEqual(100);
  });

  it('draws nothing when every value is zero', () => {
    const { bars } = waterfallGeometry(model(0, [0, 0]));
    expect(bars.every((b) => b.size === 0)).toBe(true);
  });
});

describe('waterfallGeometry without a start', () => {
  it('floats the first step from zero and draws no start bar', () => {
    const { start: _start, ...flow } = model(0, [30, -10]);
    void _start;
    const { bars } = waterfallGeometry(flow);
    expect(bars.map((b) => b.kind)).toEqual(['up', 'down', 'total']);
    expect(bars[0]).toMatchObject({ bottom: 0, below: false });
    const { connectors } = waterfallGeometry(flow);
    expect(connectors).toHaveLength(2);
    expect(connectors[0]).toBeCloseTo(bars[0]!.bottom + bars[0]!.size);
  });
});

describe('foldSteps', () => {
  const format = (n: number) => `=${n}`;

  it('leaves up to the limit alone', () => {
    const steps = Array.from({ length: WATERFALL_MAX_STEPS }, (_, i) => step(`s${i}`, i + 1));
    expect(foldSteps(steps, 'Other', format)).toBe(steps);
  });

  it('keeps the biggest movers in order and folds the rest into one step', () => {
    const deltas = [5, -90, 1, 70, -2, 60, 3, -50, 40, 30];
    const folded = foldSteps(
      deltas.map((d, i) => step(`s${i}`, d)),
      'Other',
      format
    );
    expect(folded).toHaveLength(WATERFALL_MAX_STEPS);
    expect(folded.map((s) => s.key)).toEqual(['s0', 's1', 's3', 's5', 's7', 's8', 's9', 'other']);
    expect(folded.at(-1)).toEqual({ key: 'other', label: 'Other', delta: 2, text: '=2' });
  });
});
