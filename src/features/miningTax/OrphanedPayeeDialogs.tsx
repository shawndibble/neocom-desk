import type { PayeeRecord } from '@/db';
import { ChangePayeeDialog, type ChangePayeeRequest } from './ChangePayeeDialog';
import type { DisplayRow } from './groupRows';
import type { PayeeChangeInput, PayeeChangeReceipt } from './ledgerActions';
import { RecreatePayeeDialog, type RecreateTarget } from './RecreatePayeeDialog';

interface OrphanedPayeeDialogsProps {
  changeRequest: ChangePayeeRequest | null;
  recreate: RecreateTarget | null;
  payees: readonly PayeeRecord[];
  payments: PayeeChangeInput['payments'];
  isOrphaned: (dr: DisplayRow) => boolean;
  pricesFor: (hubId: string | undefined, date: string) => ReadonlyMap<number, number>;
  onCloseChange: () => void;
  onCloseRecreate: () => void;
  onChanged: (receipt: PayeeChangeReceipt, payee: PayeeRecord, count: number) => void;
  onRecreated: (payee: PayeeRecord, count: number) => void;
}

export function OrphanedPayeeDialogs({
  changeRequest,
  recreate,
  payees,
  payments,
  isOrphaned,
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
          isOrphaned={isOrphaned}
          pricesFor={pricesFor}
          onClose={onCloseChange}
          onChanged={onChanged}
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
