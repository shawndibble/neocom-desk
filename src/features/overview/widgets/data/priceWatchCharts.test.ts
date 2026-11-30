import { describe, expect, it } from 'vitest';
import { chartFor } from '../charts/sizing';
import type { BulletChartModel } from '../charts/types';
import { priceWatchCharts } from './priceWatchCharts';

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;

const alert = (
  name: string,
  direction: 'above' | 'below',
  targetPrice: number,
  price: number | null,
  crossed = false
) => ({ typeId: name.length, name, direction, targetPrice, price, crossed });

const bulletAt = (charts: ReturnType<typeof priceWatchCharts>, size: 'S' | 'M' | 'L' | 'F') => {
  const chart = chartFor(charts, size, false);
  if (chart?.kind !== 'bullet') throw new Error('expected a bullet chart');
  return chart as BulletChartModel;
};

describe('priceWatchCharts', () => {
  const alerts = [
    alert('Far', 'above', 100, 50),
    alert('Hit', 'above', 100, 130, true),
    alert('Unpriced', 'below', 100, null),
    alert('Near', 'below', 100, 104),
  ];

  it('draws nothing with no watched price that has a price', () => {
    expect(priceWatchCharts(t, [])).toEqual({});
    expect(priceWatchCharts(t, [alert('Unpriced', 'below', 100, null)])).toEqual({});
  });

  it('S is the single most urgent row, its target in the label', () => {
    const s = bulletAt(priceWatchCharts(t, alerts), 'S');
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0]!.label).toBe('Hit overview.widgets.priceWatch.target.above 100');
    expect(s.rows[0]!.text).toBe('overview.widgets.chart.priceWatch.hit{"gap":"+30.0%"}');
    expect(s.note).not.toContain('moreInTable');
  });

  it('M, L and Full are a bullet per priced watch in the Table order, the target as the line', () => {
    const charts = priceWatchCharts(t, alerts);
    const m = bulletAt(charts, 'M');
    expect(bulletAt(charts, 'F')).toBe(m);
    expect(m.rows.map((r) => [r.label, r.text, r.color])).toEqual([
      ['Hit', 'overview.widgets.chart.priceWatch.hit{"gap":"+30.0%"}', 'warning'],
      ['Near', '+4.0%', 'accent'],
      ['Far', '−50.0%', 'neutral'],
    ]);
    expect(m.rows.map((r) => [r.value, r.target])).toEqual([
      [1.3, 1],
      [1.04, 1],
      [0.5, 1],
    ]);
    expect(new Set(m.rows.map((r) => r.max)).size).toBe(1);
    expect(m.note).toContain('moreInTable');
    expect(m.summary).toContain('Near overview.widgets.priceWatch.target.below 100: +4.0%');
  });

  it('caps the shared scale so one runaway price does not flatten the rest', () => {
    const m = bulletAt(
      priceWatchCharts(t, [alert('Spike', 'above', 10, 100), alert('Near', 'below', 100, 104)]),
      'M'
    );
    expect(m.rows[0]!.max).toBeCloseTo(2 / 0.9);
  });

  it('says nothing more is in the Table when every watch is drawn', () => {
    const m = bulletAt(priceWatchCharts(t, [alert('Near', 'below', 100, 104)]), 'M');
    expect(m.note).not.toContain('moreInTable');
  });
});
