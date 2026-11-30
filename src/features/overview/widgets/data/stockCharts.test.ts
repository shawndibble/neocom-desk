import { describe, expect, it } from 'vitest';
import type { StockBoardItem, StockBoardMarket } from '@/features/stockTargets/stockBoard';
import { chartLayout } from '../charts/sizing';
import type { BulletChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { stockCharts } from './stockCharts';
import type { KindView } from './types';

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;

const item = (typeId: number, name: string, listed: number, target: number): StockBoardItem => ({
  typeId,
  name,
  target,
  listed,
  fromHangar: 0,
  fromJobs: 0,
  toSource: Math.max(0, target - listed),
  status: listed <= 0 ? 'out' : listed < target / 2 ? 'low' : listed > target ? 'over' : 'ok',
});

const market = (listId: string, name: string, items?: StockBoardItem[]): StockBoardMarket => ({
  listId,
  name,
  summary: { out: 0, low: 0, ok: 0, over: 0, readyToList: 0, costToFill: 0, unpricedShort: 0 },
  items,
});

const bulletAt = (charts: ReturnType<typeof stockCharts>, size: WidgetSize) => {
  const chart = charts.charts?.[size];
  if (chart?.kind !== 'bullet') throw new Error('expected a bullet chart');
  return chart as BulletChartModel;
};

describe('stockCharts', () => {
  it('draws nothing with no items, so the old market stack stays (a board cached before items)', () => {
    expect(stockCharts(t, [])).toEqual({});
    expect(stockCharts(t, [market('a', 'Efa')])).toEqual({});
  });

  it('S is the single most-short item as a share of its Stock Target', () => {
    const charts = stockCharts(t, [
      market('a', 'Efa - Home', [
        item(1, 'Catalyst', 30, 40),
        item(2, 'Drake', 2, 10),
        item(3, 'Nanite Paste', 9000, 10000),
      ]),
    ]);
    const s = bulletAt(charts, 'S');
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0]).toMatchObject({ label: 'Drake', value: 0.2, target: 1, color: 'warning' });
    expect(s.rows[0]!.text).toContain('"listed":"2","target":"10"');
    expect(s.note).not.toContain('bullet.more');
    expect(s.summary).toContain('bullet.mostShort');
  });

  it('M and L draw a bullet per item, most short first, capped at six with a note', () => {
    const items = Array.from({ length: 8 }, (_, i) => item(i + 1, `Item ${i + 1}`, i * 10, 100));
    const charts = stockCharts(t, [market('a', 'Efa', items)]);
    const m = bulletAt(charts, 'M');
    expect(m.rows.map((row) => row.label)).toEqual([
      'Item 1',
      'Item 2',
      'Item 3',
      'Item 4',
      'Item 5',
      'Item 6',
    ]);
    expect(m.rows[0]!.color).toBe('warning');
    expect(m.rows[5]!.color).toBe('neutral');
    expect(m.note).toContain('overview.widgets.chart.stock.bullet.more{"shown":6,"count":8}');
    expect(bulletAt(charts, 'L')).toBe(m);
  });

  it('shares one scale as a share of each Stock Target, so a 10-unit and a 10,000-unit target compare', () => {
    const m = bulletAt(
      stockCharts(t, [market('a', 'Efa', [item(1, 'Small', 5, 10), item(2, 'Big', 5000, 10000)])]),
      'M'
    );
    expect(m.rows.map((row) => row.value)).toEqual([0.5, 0.5]);
    expect(new Set(m.rows.map((row) => row.max)).size).toBe(1);
  });

  it('names the market only when items span more than one', () => {
    const one = bulletAt(stockCharts(t, [market('a', 'Efa', [item(1, 'Drake', 1, 10)])]), 'M');
    expect(one.rows[0]!.label).toBe('Drake');
    const two = stockCharts(t, [
      market('a', 'Efa - Home', [item(1, 'Drake', 1, 10)]),
      market('b', 'Amarr', [item(1, 'Drake', 8, 10)]),
    ]);
    expect(bulletAt(two, 'M').rows.map((row) => row.label)).toEqual([
      'Drake · Efa',
      'Drake · Amarr',
    ]);
    expect(two.besideTables?.F?.rows.map((row) => row.cells[0])).toEqual([
      'Drake · Efa',
      'Drake · Amarr',
    ]);
  });

  it('Full puts the Shortfall split in its own Table beside the bullets', () => {
    const charts = stockCharts(t, [
      market('a', 'Efa', [{ ...item(1, 'Drake', 2, 10), fromHangar: 3, fromJobs: 1, toSource: 4 }]),
    ]);
    const table = charts.besideTables?.F;
    expect(table?.columns.map((column) => column.key)).toEqual([
      'item',
      'toSource',
      'ready',
      'inJobs',
      'listed',
      'target',
    ]);
    expect(table?.rows[0]!.cells).toEqual(['Drake', '4', '3', '1', '2', '10']);
    expect(table?.rows[0]!.to).toBe('/market/stock/a');
    const view = { charts: charts.charts, besideTables: charts.besideTables } as KindView;
    expect(chartLayout(view, 'F', false)).toMatchObject({ table, placement: 'beside' });
  });
});
