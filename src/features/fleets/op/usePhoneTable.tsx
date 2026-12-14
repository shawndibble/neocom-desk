import { useState } from 'react';
import { DataTableSortPicker, type DataTableColumn, type DataTableSort } from '@/components/ui';
import { useIsPhone } from '@/lib/useIsPhone';

export function usePhoneTable<T>(
  columns: readonly DataTableColumn<T>[],
  rows: readonly T[],
  initial: DataTableSort | null = null
) {
  const phone = useIsPhone();
  const [sort, setSort] = useState<DataTableSort | null>(initial);
  const shown = phone ? columns.filter((column) => !column.phoneHidden) : [...columns];
  const picker = phone ? (
    <DataTableSortPicker
      iconOnly
      columns={shown}
      rows={rows}
      sort={sort ?? undefined}
      onSortChange={setSort}
    />
  ) : null;
  return { table: { sort, onSortChange: setSort, columns: shown, rows }, picker };
}
