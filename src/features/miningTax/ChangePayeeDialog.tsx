import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Modal,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tooltip,
} from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import type { PayeeRecord } from '@/db';
import type { DisplayRow } from './groupRows';
import { changePayee, type PayeeChangeReceipt } from './ledgerActions';
import { LedgerActionError } from './LedgerActionError';
import { payeeChangeInput } from './selection';
import { useLedgerAction } from './useLedgerAction';

interface ChangePayeeDialogProps {
  rows: readonly DisplayRow[];
  payees: readonly PayeeRecord[];
  pricesFor: (hubId: string | undefined, date: string) => ReadonlyMap<number, number>;
  onClose: () => void;
  onChanged: (receipt: PayeeChangeReceipt, payee: PayeeRecord, count: number) => void;
}

export function ChangePayeeDialog({
  rows,
  payees,
  pricesFor,
  onClose,
  onChanged,
}: ChangePayeeDialogProps) {
  const { t } = useTranslation();
  const [payeeId, setPayeeId] = useState('');
  const { pending, error, run } = useLedgerAction();
  const target = payees.find((p) => p.id === payeeId);
  const unassigned = rows.filter((dr) => dr.assignment === null).length;

  async function confirm() {
    if (!target) return;
    const result = await run(() => changePayee(target, payeeChangeInput(rows, target, pricesFor)));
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
        <LedgerActionError error={error} />
        <DialogFooter>
          <Button onClick={onClose}>{t('filters.cancel')}</Button>
          <Tooltip content={target ? null : t('miningTax.payees.moveAndDeleteNeedsTarget')}>
            <Button
              variant="primary"
              loading={pending}
              aria-disabled={!target || undefined}
              onClick={() => void confirm()}
            >
              {t('miningTax.changePayee.confirm')}
            </Button>
          </Tooltip>
        </DialogFooter>
      </div>
    </Modal>
  );
}
