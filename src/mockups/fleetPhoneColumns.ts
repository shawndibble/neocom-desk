import type { DataTableColumn } from '@/components/ui';
import { useIsPhone } from '@/lib/useIsPhone';

export function usePhoneColumns<T>(columns: DataTableColumn<T>[]) {
  const phone = useIsPhone();
  return phone ? columns.filter((column) => !column.phoneHidden) : columns;
}
