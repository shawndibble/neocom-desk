import { chartLabelWidthPx } from '@/lib/chartLabelFit';
import { scalePx } from '@/lib/fontScale';
import type { WidgetSize } from './kinds';
import type { KindView, ListRow, TableCell, TableColumn, TableModel } from './data/types';

export const TABLE_ROWS: Record<WidgetSize, number> = { S: 4, M: 5, L: 8, F: 12 };

export const COLUMN_BUDGET: Record<WidgetSize, number> = { S: 2, M: 4, L: 6, F: Infinity };

export const columnSize = (size: WidgetSize, phone: boolean): WidgetSize =>
  phone && (size === 'L' || size === 'F') ? 'M' : size;

function pickIndexes(columns: readonly TableColumn[], picked: readonly string[] = []): number[] {
  const indexes = picked.flatMap((key) => {
    const index = columns.findIndex((column, i) => i > 0 && column.key === key);
    return index === -1 ? [] : [index];
  });
  return [...new Set(indexes)].sort((a, b) => a - b);
}

function rankedIndexes(columns: readonly TableColumn[], picked?: readonly string[]): number[] {
  const byPick = pickIndexes(columns, picked);
  if (byPick.length > 0) return byPick;
  return columns
    .map((column, index) => ({ index, rank: column.priority ?? index }))
    .filter(({ index }) => index > 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ index }) => index);
}

export function shownPick(
  columns: readonly TableColumn[],
  size: WidgetSize,
  picked?: readonly string[]
): string[] {
  const byPick = pickIndexes(columns, picked);
  const kept = (byPick.length > 0 ? byPick : rankedIndexes(columns)).slice(
    0,
    COLUMN_BUDGET[size] - 1
  );
  return kept.map((index) => columns[index]!.key);
}

export function togglePick(
  columns: readonly TableColumn[],
  size: WidgetSize,
  picked: readonly string[] | undefined,
  key: string
): string[] {
  const current = shownPick(columns, size, picked);
  const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
  return columns.map((column) => column.key).filter((k, i) => i > 0 && next.includes(k));
}

export function visibleColumns(
  columns: readonly TableColumn[],
  size: WidgetSize,
  picked?: readonly string[]
): TableColumn[] {
  const keep = rankedIndexes(columns, picked).slice(0, COLUMN_BUDGET[size] - 1);
  const kept = new Set([0, ...keep]);
  return columns.filter((_, index) => kept.has(index));
}

const DEFAULT_MIN_WIDTH = 64;
const HEADER_TRACKING_PX = 1.1;
const HEADER_CELL_PAD_PX = 12;
const HEADER_SORT_GLYPH_PX = 20;

const headerWidthPx = ({ label, sortable }: TableColumn) =>
  chartLabelWidthPx(label.toUpperCase()) +
  scalePx(
    label.length * HEADER_TRACKING_PX + HEADER_CELL_PAD_PX + (sortable ? HEADER_SORT_GLYPH_PX : 0)
  );

export function fitColumns(
  columns: readonly TableColumn[],
  boxWidth: number,
  picked?: readonly string[]
): TableColumn[] {
  if (columns.length === 0) return [];
  const need = (column: TableColumn) =>
    Math.max(column.minWidth ?? DEFAULT_MIN_WIDTH, headerWidthPx(column));
  let used = need(columns[0]);
  const kept = new Set([0]);
  for (const index of rankedIndexes(columns, picked)) {
    used += need(columns[index]);
    if (used > boxWidth) break;
    kept.add(index);
  }
  return columns.filter((_, index) => kept.has(index));
}

export function rowsToTable(rows: readonly ListRow[]): TableModel {
  const hasDetail = rows.some((row) => row.detail !== undefined);
  const columns: TableColumn[] = [{ key: 'title', label: '', priority: 0 }];
  if (hasDetail) columns.push({ key: 'detail', label: '', priority: 2 });
  columns.push({ key: 'value', label: '', align: 'end', priority: 1 });
  return {
    columns,
    rows: rows.map((row) => {
      const value: TableCell =
        row.iskAmount === undefined ? row.value : { text: row.value, iskAmount: row.iskAmount };
      const cells: TableCell[] = [row.title];
      if (hasDetail) cells.push(row.detail ?? '');
      cells.push(value);
      return { key: row.key, cells, tone: row.tone, to: row.to };
    }),
  };
}

export function tableOf(view: KindView, size: WidgetSize): TableModel {
  return view.tables?.[size] ?? view.table ?? rowsToTable(view.rows);
}

export function besideTable(
  table: TableModel,
  { omit, fitWidth }: { omit: readonly string[]; fitWidth?: boolean }
): TableModel {
  const keep = table.columns.flatMap((column, index) =>
    index === 0 || !omit.includes(column.key) ? [index] : []
  );
  const pick = <T>(values: readonly T[]): T[] =>
    keep.flatMap((i) => (i < values.length ? [values[i]!] : []));
  return {
    ...table,
    columns: pick(table.columns),
    rows: table.rows.map((row) => ({
      ...row,
      cells: pick(row.cells),
      ...(row.sort && { sort: pick(row.sort) }),
    })),
    ...(fitWidth && { fitWidth: true as const }),
  };
}
