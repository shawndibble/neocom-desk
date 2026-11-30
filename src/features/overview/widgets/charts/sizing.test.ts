import { describe, expect, it } from 'vitest';
import type { KindView, TableModel } from '../data/types';
import { pairOf } from './pair';
import type { ChartModel, SingleChartModel } from './types';
import { chartFor, chartLayout, chartSize, isWide } from './sizing';

const chart = (summary: string): ChartModel => ({
  kind: 'hbars',
  rows: [],
  summary,
});

const view = (over: Partial<KindView>) => over as KindView;

describe('chartFor', () => {
  it('takes the chart drawn for the size, falling back to the one chart', () => {
    const sized = view({ chart: chart('any'), charts: { S: chart('small'), F: chart('full') } });
    expect(chartFor(sized, 'S', false)?.summary).toBe('small');
    expect(chartFor(sized, 'M', false)?.summary).toBe('any');
    expect(chartFor(sized, 'F', false)?.summary).toBe('full');
  });

  it('draws the Large chart for a Full widget on a phone, which is no wider than Large', () => {
    const sized = view({ charts: { L: chart('large'), F: chart('full') } });
    expect(chartFor(sized, 'F', true)?.summary).toBe('large');
    expect(chartFor(sized, 'L', true)?.summary).toBe('large');
  });

  it('names the size whose chart is drawn, so the Table beside it is the one for that chart', () => {
    expect(chartSize('F', true)).toBe('L');
    expect(chartSize('F', false)).toBe('F');
    expect(chartSize('M', true)).toBe('M');
  });

  it('gives a timeline, punchcard and route strip the full width, with no table beside them', () => {
    expect(isWide({ kind: 'timeline' } as ChartModel)).toBe(true);
    expect(isWide({ kind: 'punchcard' } as ChartModel)).toBe(true);
    expect(isWide({ kind: 'route' } as ChartModel)).toBe(true);
    expect(isWide(chart('bars'))).toBe(false);
  });

  it('gives a pair of charts the full width, so its Table goes below it', () => {
    expect(isWide(pairOf(chart('one') as SingleChartModel, chart('two') as SingleChartModel))).toBe(
      true
    );
  });
});

const table = (name: string, fitWidth = false): TableModel => ({
  columns: [{ key: name, label: name }],
  rows: [{ key: 'r', cells: [name] }],
  ...(fitWidth ? { fitWidth } : {}),
});
const wide = (summary: string): ChartModel =>
  ({ kind: 'punchcard', summary }) as unknown as ChartModel;
const layoutOf = (over: Partial<KindView>, size: 'S' | 'M' | 'L' | 'F', phone: boolean) => {
  const layout = chartLayout(view({ rows: [], ...over }), size, phone);
  return (
    layout && [
      layout.chart.summary,
      layout.table?.columns[0]?.key ?? null,
      layout.placement,
      layout.columnsSize,
    ]
  );
};

describe('chartLayout', () => {
  const below = {
    table: table('list'),
    charts: { L: wide('large'), F: wide('full') },
    chartTables: { F: table('ships') },
  };

  it('draws a wide chart’s own Table below it on a desktop, never the Table view’s list', () => {
    expect(layoutOf(below, 'F', false)).toEqual(['full', 'ships', 'below', 'F']);
    expect(layoutOf(below, 'L', false)).toEqual(['large', null, null, 'L']);
  });

  it('draws a pair of charts at Full with its own Table below, full width', () => {
    const one = chart('one') as SingleChartModel;
    const paired = {
      table: table('list'),
      charts: { L: chart('large'), F: pairOf(one, one) },
      chartTables: { F: table('groups') },
    };
    expect(layoutOf(paired, 'F', false)).toEqual(['one one', 'groups', 'below', 'F']);
    expect(layoutOf(paired, 'L', false)).toEqual(['large', 'list', 'beside', 'S']);
  });

  it('on a phone a Full widget is drawn as Large, chart and Table alike', () => {
    expect(layoutOf(below, 'F', true)).toEqual(['large', null, null, 'M']);
    expect(layoutOf({ ...below, chartTables: { L: table('ships') } }, 'F', true)).toEqual([
      'large',
      'ships',
      'below',
      'M',
    ]);
  });

  it('puts the Table view’s table beside a narrow chart at Large and Full', () => {
    const narrow = { table: table('list'), charts: { L: chart('large'), F: chart('full') } };
    expect(layoutOf(narrow, 'L', false)).toEqual(['large', 'list', 'beside', 'S']);
    expect(layoutOf(narrow, 'F', false)).toEqual(['full', 'list', 'beside', 'M']);
    expect(layoutOf({ ...narrow, table: table('list', true) }, 'L', false)).toEqual([
      'large',
      'list',
      'beside',
      'M',
    ]);
    expect(layoutOf(narrow, 'F', true)).toEqual(['large', 'list', 'beside', 'S']);
  });

  it('prefers the chart’s own Table beside it over the Table view’s', () => {
    const own = { table: table('list'), chart: chart('any'), chartTables: { L: table('own') } };
    expect(layoutOf(own, 'L', false)).toEqual(['any', 'own', 'beside', 'S']);
  });

  it('draws no table beside a chart whose rows already carry the figures, Table view untouched', () => {
    const rich = { table: table('list'), chart: chart('any'), chartTables: { L: null } };
    expect(layoutOf(rich, 'L', false)).toEqual(['any', null, null, 'L']);
    expect(layoutOf(rich, 'F', false)).toEqual(['any', 'list', 'beside', 'M']);
  });

  it('draws no table at Small and Medium, with no rows, or without a chart', () => {
    const narrow = { table: table('list'), chart: chart('any') };
    expect(layoutOf(narrow, 'M', false)).toEqual(['any', null, null, 'M']);
    expect(layoutOf({ chart: chart('any'), table: { columns: [], rows: [] } }, 'L', false)).toEqual(
      ['any', null, null, 'L']
    );
    expect(layoutOf({ table: table('list') }, 'L', false)).toBeNull();
  });
});
