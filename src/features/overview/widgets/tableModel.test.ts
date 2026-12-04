import { describe, expect, it } from 'vitest';
import type { KindView, ListRow, TableColumn } from './data/types';
import {
  besideTable,
  columnSize,
  fitColumns,
  rowsToTable,
  shownPick,
  tableOf,
  togglePick,
  visibleColumns,
} from './tableModel';

const col = (key: string, priority?: number, align?: 'start' | 'end'): TableColumn => ({
  key,
  label: key,
  priority,
  align,
});
const FIVE = [col('a'), col('b'), col('c'), col('d'), col('e')];

describe('visibleColumns', () => {
  it('keeps the first two columns at Small', () => {
    expect(visibleColumns(FIVE, 'S').map((c) => c.key)).toEqual(['a', 'b']);
  });

  it('keeps the first column and the best other by priority at Small', () => {
    const cols = [col('name'), col('detail', 3), col('value', 1)];
    expect(visibleColumns(cols, 'S').map((c) => c.key)).toEqual(['name', 'value']);
  });

  it('keeps the first four by priority at Medium, in their own order', () => {
    const cols = [col('a'), col('b', 4), col('c', 1), col('d', 3), col('e', 2)];
    expect(visibleColumns(cols, 'M').map((c) => c.key)).toEqual(['a', 'c', 'd', 'e']);
  });

  it('keeps six at Large and everything at Full', () => {
    const eight = [...FIVE, col('f'), col('g'), col('h')];
    expect(visibleColumns(eight, 'L').map((c) => c.key)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(visibleColumns(eight, 'F')).toHaveLength(8);
  });

  it('shows the picked columns after the first, in list order, so a small size keeps the earliest', () => {
    expect(visibleColumns(FIVE, 'L', ['e', 'c']).map((c) => c.key)).toEqual(['a', 'c', 'e']);
    expect(visibleColumns(FIVE, 'S', ['e', 'c']).map((c) => c.key)).toEqual(['a', 'c']);
  });

  it('ticks only the columns a size draws, and an earlier tick changes the table', () => {
    expect(shownPick(FIVE, 'S', ['e', 'c'])).toEqual(['c']);
    expect(shownPick(FIVE, 'S', togglePick(FIVE, 'S', ['e'], 'c'))).toEqual(['c']);
  });

  it('ignores picks the table no longer has, falling back to the default when none is left', () => {
    expect(visibleColumns(FIVE, 'M', ['gone', 'd']).map((c) => c.key)).toEqual(['a', 'd']);
    expect(visibleColumns(FIVE, 'M', ['gone', 'a'])).toHaveLength(4);
  });

  it('never drops below what it has', () => {
    expect(visibleColumns([col('a'), col('b')], 'M')).toHaveLength(2);
    expect(visibleColumns([col('a')], 'S')).toHaveLength(1);
  });
});

describe('columnSize', () => {
  it('gives a Large or Full table the Medium budget on a phone, where it is one column wide', () => {
    expect(columnSize('L', true)).toBe('M');
    expect(columnSize('F', true)).toBe('M');
    expect(columnSize('L', false)).toBe('L');
    expect(columnSize('S', true)).toBe('S');
  });
});

describe('shownPick and togglePick', () => {
  const ranked = [col('a'), col('b', 3), col('c', 1), col('d', 2), col('e', 4)];

  it('ticks the default columns for the size in priority order', () => {
    expect(shownPick(ranked, 'M')).toEqual(['c', 'd', 'b']);
    expect(shownPick(ranked, 'F')).toEqual(['c', 'd', 'b', 'e']);
  });

  it('starts a pick from that priority order, so the first tick keeps what led', () => {
    expect(togglePick(ranked, 'M', undefined, 'e')).toEqual(['b', 'c', 'd', 'e']);
    expect(togglePick(ranked, 'M', undefined, 'd')).toEqual(['b', 'c']);
  });

  it('drops keys the table no longer has, and falls back when none is left', () => {
    expect(shownPick(ranked, 'M', ['gone', 'e'])).toEqual(['e']);
    expect(togglePick(ranked, 'M', ['gone', 'e'], 'b')).toEqual(['b', 'e']);
    expect(shownPick(ranked, 'S', ['gone'])).toEqual(['c']);
  });
});

const rows: ListRow[] = [
  { key: 'x', title: 'Item', detail: 'Now', value: '3d', tone: 'warning', to: '/x' },
  { key: 'y', title: 'Other', value: '1.2M', iskAmount: 1_200_000, tone: 'clear' },
];

describe('rowsToTable', () => {
  it('turns list rows into name, detail and value columns', () => {
    const table = rowsToTable(rows);
    expect(table.columns.map((c) => c.key)).toEqual(['title', 'detail', 'value']);
    expect(table.columns[2].align).toBe('end');
    expect(table.rows[0]).toEqual({
      key: 'x',
      cells: ['Item', 'Now', '3d'],
      tone: 'warning',
      to: '/x',
    });
  });

  it('keeps the exact ISK behind a figure', () => {
    expect(rowsToTable(rows).rows[1].cells[2]).toEqual({ text: '1.2M', iskAmount: 1_200_000 });
  });

  it('drops the detail column when no row has one', () => {
    const table = rowsToTable([rows[1]]);
    expect(table.columns.map((c) => c.key)).toEqual(['title', 'value']);
    expect(table.rows[0].cells).toHaveLength(2);
  });

  it('has no header labels, so the table draws no header row', () => {
    expect(rowsToTable(rows).columns.every((c) => c.label === '')).toBe(true);
  });

  it('shows the name and the value at Small, whatever the detail', () => {
    expect(visibleColumns(rowsToTable(rows).columns, 'S').map((c) => c.key)).toEqual([
      'title',
      'value',
    ]);
  });
});

describe('tableOf', () => {
  const base = { rows } as KindView;
  it('prefers the kind own table', () => {
    const table = { columns: [col('only')], rows: [] };
    expect(tableOf({ ...base, table }, 'M')).toBe(table);
  });
  it('takes the table drawn for the size when the kind has one', () => {
    const table = { columns: [col('only')], rows: [] };
    const large = { columns: [col('large')], rows: [] };
    const view = { ...base, table, tables: { L: large, F: large } };
    expect(tableOf(view, 'M')).toBe(table);
    expect(tableOf(view, 'L')).toBe(large);
  });
  it('falls back to the list rows', () => {
    expect(tableOf(base, 'S').rows).toHaveLength(2);
  });
});

describe('fitColumns', () => {
  const wide = (key: string, minWidth?: number, priority?: number): TableColumn => ({
    key,
    label: key,
    minWidth,
    priority,
  });
  const keys = (cols: TableColumn[]) => cols.map((c) => c.key);

  it('keeps every column when they all fit', () => {
    const cols = [wide('a', 100), wide('b', 100), wide('c', 100)];
    expect(keys(fitColumns(cols, 300))).toEqual(['a', 'b', 'c']);
  });

  it('drops the worst priority first and keeps display order', () => {
    const cols = [wide('a', 100), wide('b', 100, 3), wide('c', 100, 1), wide('d', 100, 2)];
    expect(keys(fitColumns(cols, 300))).toEqual(['a', 'c', 'd']);
  });

  it('keeps the first column even when it is wider than the box', () => {
    const cols = [wide('a', 500), wide('b', 50)];
    expect(keys(fitColumns(cols, 200))).toEqual(['a']);
  });

  it('counts a missing minWidth as 64', () => {
    const cols = [wide('a'), wide('b'), wide('c')];
    expect(keys(fitColumns(cols, 128))).toEqual(['a', 'b']);
  });

  it('counts a header that is wider than its minWidth, so a long header never spills out', () => {
    const cols: TableColumn[] = [
      { key: 'a', label: 'a', minWidth: 100 },
      { key: 'b', label: 'A column header far wider than its minWidth', minWidth: 10 },
    ];
    expect(keys(fitColumns(cols, 200))).toEqual(['a']);
    expect(keys(fitColumns([cols[0]!, { ...cols[1]!, label: 'b' }], 200))).toEqual(['a', 'b']);
  });

  it('counts the sort glyph of a sortable header', () => {
    const name: TableColumn = { key: 'a', label: 'a', minWidth: 100 };
    const share: TableColumn = { key: 'b', label: 'Share of flow', minWidth: 10 };
    expect(keys(fitColumns([name, share], 230))).toEqual(['a', 'b']);
    expect(keys(fitColumns([name, { ...share, sortable: true }], 230))).toEqual(['a']);
  });

  it('stops at the first column that does not fit, never skipping to a smaller one', () => {
    const cols = [wide('a', 100), wide('b', 300, 1), wide('c', 50, 2)];
    expect(keys(fitColumns(cols, 200))).toEqual(['a']);
  });
});

describe('besideTable', () => {
  const table = {
    columns: [col('name', 0), col('gap', 1), col('now', 2), col('target', 3)],
    rows: [
      { key: 'a', cells: ['Tritanium', '+4%', '5.1', '5.0'], sort: ['Tritanium', 4, 5.1, 5] },
      { key: 'b', cells: ['Pyerite', '-2%', '9.9', '10'], to: '/market' },
    ],
    footer: 'note',
  };

  it('drops the columns the chart already prints, cells and sort keys with them', () => {
    const beside = besideTable(table, { omit: ['gap'] });
    expect(beside.columns.map((c) => c.key)).toEqual(['name', 'now', 'target']);
    expect(beside.rows[0]).toMatchObject({
      cells: ['Tritanium', '5.1', '5.0'],
      sort: ['Tritanium', 5.1, 5],
    });
    expect(beside.rows[1]).toMatchObject({ cells: ['Pyerite', '9.9', '10'], to: '/market' });
    expect(beside.footer).toBe('note');
    expect(visibleColumns(beside.columns, 'S').map((c) => c.key)).toEqual(['name', 'now']);
  });

  it('never drops the name column and can fit to width', () => {
    const beside = besideTable(table, { omit: ['name', 'now'], fitWidth: true });
    expect(beside.columns.map((c) => c.key)).toEqual(['name', 'gap', 'target']);
    expect(beside.fitWidth).toBe(true);
    expect(table.columns).toHaveLength(4);
  });
});
