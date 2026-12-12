import type { DataTableColumn } from '@/components/ui';
import { COL_ICON } from '@/components/ui/dataTableWidths';
import { type ContactIdentity } from '@/features/character/contactsFilter';
import { ContactPortrait } from '@/features/character/ContactCells';

export function portraitColumn<T>(identity: (row: T) => ContactIdentity): DataTableColumn<T> {
  return {
    id: 'portrait',
    header: '',
    width: COL_ICON,
    className: 'w-0 pr-0',
    stackEdge: 'start',
    render: (row) => <ContactPortrait contact={identity(row)} />,
  };
}
