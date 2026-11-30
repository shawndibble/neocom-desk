import { describe, expect, it } from 'vitest';
import { waterfallGeometry } from './waterfallGeometry';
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
    const { bars, zero, connectors } = waterfallGeometry(model([50, 30, -40]));
    expect(zero).toBe(0);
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
    const { bars, zero, connectors } = waterfallGeometry(model([40, -80, 20]));
    expect(zero).toBe(50);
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
