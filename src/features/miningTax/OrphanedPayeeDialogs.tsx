import type { MiningTaxAssignmentRecord, PayeeRecord } from '@/db';
import { ChangePayeeDialog, type ChangePayeeRequest } from './ChangePayeeDialog';
import type { LedgerActionResult, PayeeChangeInput, PayeeChangeReceipt } from './ledgerActions';
import { OrphanAssignDialog } from './OrphanAssignDialog';
import type { OrphanEntryNames } from './OrphanEntryList';
import { RecreatePayeeDialog, type RecreateTarget } from './RecreatePayeeDialog';

interface OrphanedPayeeDialogsProps {
  changeRequest: ChangePayeeRequest | null;
  recreate: RecreateTarget | null;
  assignOrphans: readonly MiningTaxAssignmentRecord[] | null;
  names: OrphanEntryNames;
  onDismissOrphans: (
    entries: readonly MiningTaxAssignmentRecord[]
  ) => Promise<LedgerActionResult<unknown>>;
  onCloseAssignOrphans: () => void;
  payees: readonly PayeeRecord[];
  payments: PayeeChangeInput['payments'];
  pricesFor: (hubId: string | undefined, date: string) => ReadonlyMap<number, number>;
  onCloseChange: () => void;
  onCloseRecreate: () => void;
  onChanged: (receipt: PayeeChangeReceipt, payee: PayeeRecord, count: number) => void;
  onRecreated: (payee: PayeeRecord, count: number) => void;
}

export function OrphanedPayeeDialogs({
  changeRequest,
  recreate,
  assignOrphans,
  names,
  onDismissOrphans,
  onCloseAssignOrphans,
  payees,
  payments,
  pricesFor,
  onCloseChange,
  onCloseRecreate,
  onChanged,
  onRecreated,
}: OrphanedPayeeDialogsProps) {
  return (
    <>
      {changeRequest && (
        <ChangePayeeDialog
          request={changeRequest}
          payees={payees}
          payments={payments}
          pricesFor={pricesFor}
          onClose={onCloseChange}
          onChanged={onChanged}
        />
      )}
      {assignOrphans && (
        <OrphanAssignDialog
          entries={assignOrphans}
          names={names}
          payees={payees}
          payments={payments}
          onClose={onCloseAssignOrphans}
          onChanged={onChanged}
          onDismiss={onDismissOrphans}
        />
      )}
      {recreate && (
        <RecreatePayeeDialog
          target={recreate}
          payments={payments}
          onClose={onCloseRecreate}
          onRecreated={(payee) => onRecreated(payee, recreate.group.assignments.length)}
        />
      )}
    </>
  );
}
