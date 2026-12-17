import type { DataTableColumn } from './dataTableTypes';

export type EmptyCheckColumn<T> = Pick<
  DataTableColumn<T>,
  'id' | 'align' | 'sortValue' | 'primary' | 'stickyStart' | 'cardCorner' | 'cardActions'
>;

const BLANK_TEXT = new Set(['', '-', '—', '–']);

function isBlank(value: string | number | undefined, numeric: boolean): boolean {
  if (value === undefined) return true;
  if (value === 0) return numeric;
  return typeof value === 'string' && BLANK_TEXT.has(value.trim());
}

function canHide<T>(column: EmptyCheckColumn<T>): boolean {
  return Boolean(
    column.sortValue &&
    !column.primary &&
    !column.stickyStart &&
    !column.cardCorner &&
    !column.cardActions
  );
}

export function emptyColumnIds<T>(
  columns: readonly EmptyCheckColumn<T>[],
  rows: readonly T[]
): ReadonlySet<string> {
  const empty = new Set<string>();
  if (rows.length === 0) return empty;
  for (const column of columns) {
    const { sortValue } = column;
    if (
      sortValue &&
      canHide(column) &&
      rows.every((row) => isBlank(sortValue(row), column.align === 'right'))
    ) {
      empty.add(column.id);
    }
  }
  return empty;
}
