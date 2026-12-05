import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Modal,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import type { PayeeRecord } from '@/db';
import type { DisplayRow } from './groupRows';
import { changePayee, type PayeeChangeInput, type PayeeChangeReceipt } from './ledgerActions';
import { LedgerActionError } from './LedgerActionError';
import { payeeChangeInput } from './selection';
import { useLedgerAction } from './useLedgerAction';

export interface ChangePayeeRequest {
  rows: readonly DisplayRow[];
  onlyDeletedPayees: boolean;
}

interface ChangePayeeDialogProps {
  request: ChangePayeeRequest;
  payees: readonly PayeeRecord[];
  payments: PayeeChangeInput['payments'];
  isOrphaned: (dr: DisplayRow) => boolean;
  pricesFor: (hubId: string | undefined, date: string) => ReadonlyMap<number, number>;
  onClose: () => void;
  onChanged: (receipt: PayeeChangeReceipt, payee: PayeeRecord, count: number) => void;
}

export function ChangePayeeDialog({
  request: { rows, onlyDeletedPayees },
  payees,
  payments,
  isOrphaned,
  pricesFor,
  onClose,
  onChanged,
}: ChangePayeeDialogProps) {
  const { t } = useTranslation();
  const reasonId = useId();
  const [payeeId, setPayeeId] = useState('');
  const { pending, error, run } = useLedgerAction();
  const target = payees.find((p) => p.id === payeeId);
  const unassigned = rows.filter((dr) => dr.assignment === null).length;
  const paidElsewhere = rows.filter((dr) => dr.status === 'paid' && !isOrphaned(dr)).length;

  async function confirm() {
    if (!target) return;
    const result = await run(() =>
      changePayee(target, {
        ...payeeChangeInput(rows, target, pricesFor),
        onlyDeletedPayees,
        payments,
      })
    );
    if (!result.ok) return;
    onChanged(result.value, target, rows.length);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      dismissOnOutsidePress={false}
      title={t('miningTax.changePayee.title', { count: rows.length })}
    >
      <div className="space-y-3 text-sm">
        <p className="text-xs text-text-dim">{t('miningTax.changePayee.body')}</p>
        {paidElsewhere > 0 && (
          <p className="text-xs text-text-dim">
            {t('miningTax.changePayee.paidNote', { count: paidElsewhere })}
          </p>
        )}
        {unassigned > 0 && (
          <p className="text-xs text-text-dim">
            {t('miningTax.changePayee.unassignedNote', { count: unassigned })}
          </p>
        )}
        <Select value={payeeId} onValueChange={setPayeeId}>
          <SelectTrigger aria-label={t('miningTax.payeeLabel')}>
            <SelectValue placeholder={t('miningTax.payeePlaceholder')} />
          </SelectTrigger>
          <SelectContent>
            {payees.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!target && (
          <p id={reasonId} className="text-xs text-text-dim">
            {t('miningTax.changePayee.needsPayee')}
          </p>
        )}
        <LedgerActionError error={error} />
        <DialogFooter>
          <Button onClick={onClose}>{t('filters.cancel')}</Button>
          <Button
            variant="primary"
            loading={pending}
            aria-disabled={!target || undefined}
            aria-describedby={target ? undefined : reasonId}
            onClick={() => void confirm()}
          >
            {t('miningTax.changePayee.confirm')}
          </Button>
        </DialogFooter>
      </div>
    </Modal>
  );
}
