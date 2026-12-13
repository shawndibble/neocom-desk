import { useState } from 'react';
import { DataTableSortPicker, type DataTableColumn, type DataTableSort } from '@/components/ui';
import { useIsPhone } from '@/lib/useIsPhone';

export function usePhoneSort<T>(
  columns: readonly DataTableColumn<T>[],
  rows: readonly T[],
  initial: DataTableSort | null = null
) {
  const phone = useIsPhone();
  const [sort, setSort] = useState<DataTableSort | null>(initial);
  const picker = phone ? (
    <DataTableSortPicker
      iconOnly
      columns={columns}
      rows={rows}
      sort={sort ?? undefined}
      onSortChange={setSort}
    />
  ) : null;
  return { table: { sort, onSortChange: setSort }, picker };
}
