import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  Modal,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { DividedList } from '@/components/ui/DividedList';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import type { MiningTaxAssignmentRecord, PayeeRecord } from '@/db';
import { cx } from '@/lib/cx';
import { toggleInSet } from '@/lib/sets';
import type { DisplayRow } from './groupRows';
import {
  changePayee,
  type LedgerActionResult,
  type PayeeChangeInput,
  type PayeeChangeReceipt,
} from './ledgerActions';
import { LedgerActionError } from './LedgerActionError';
import { OrphanEntryLine, type OrphanEntryNames } from './OrphanEntryList';
import { byDate } from './orphanedPayees';
import { payeeChangeInput } from './selection';
import { useLedgerAction } from './useLedgerAction';

export interface OrphanChoice {
  entries: readonly MiningTaxAssignmentRecord[];
  names: OrphanEntryNames;
  dismiss: (entries: readonly MiningTaxAssignmentRecord[]) => Promise<LedgerActionResult<unknown>>;
}

export interface ChangePayeeRequest {
  rows: readonly DisplayRow[];
  onlyDeletedPayees: boolean;
  orphans?: OrphanChoice;
}

interface ChangePayeeDialogProps {
  request: ChangePayeeRequest;
  payees: readonly PayeeRecord[];
  payments: PayeeChangeInput['payments'];
  pricesFor: (hubId: string | undefined, date: string) => ReadonlyMap<number, number>;
  onClose: () => void;
  onChanged: (receipt: PayeeChangeReceipt, payee: PayeeRecord, count: number) => void;
}

export function ChangePayeeDialog({
  request: { rows, onlyDeletedPayees, orphans },
  payees,
  payments,
  pricesFor,
  onClose,
  onChanged,
}: ChangePayeeDialogProps) {
  const { t } = useTranslation();
  const reasonId = useId();
  const [payeeId, setPayeeId] = useState('');
  const { pending, error, run } = useLedgerAction();
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const target = payees.find((p) => p.id === payeeId);
  const unassigned = rows.filter((dr) => dr.assignment === null).length;
  const included = useMemo(
    () => (orphans ? byDate(orphans.entries).filter((a) => !excluded.has(a.id)) : []),
    [orphans, excluded]
  );
  const count = orphans ? included.length : rows.length;

  async function confirm() {
    if (!target || count === 0) return;
    const input = payeeChangeInput(rows, target, pricesFor);
    const ids = new Set(included.map((a) => a.id));
    const result = await run(() =>
      changePayee(target, {
        ...(orphans ? { assignments: input.assignments.filter((a) => ids.has(a.id)) } : input),
        onlyDeletedPayees,
        payments,
      })
    );
    if (!result.ok) return;
    onChanged(result.value, target, count);
    onClose();
  }

  async function dismiss() {
    if (!orphans || count === 0) return;
    await run(() => orphans.dismiss(included), onClose);
  }

  return (
    <Modal
      open
      onClose={onClose}
      dismissOnOutsidePress={false}
      title={
        orphans
          ? t('miningTax.changePayee.orphanTitle')
          : t('miningTax.changePayee.title', { count: rows.length })
      }
    >
      <div className="space-y-3 text-sm">
        <p className="text-xs text-text-dim">
          {t(orphans ? 'miningTax.changePayee.orphanBody' : 'miningTax.changePayee.body')}
        </p>
        {orphans && (
          <DividedList as="ul" className="max-h-60 overflow-y-auto">
            {byDate(orphans.entries).map((a) => {
              const on = !excluded.has(a.id);
              return (
                <li key={a.id}>
                  <label
                    className={cx(
                      'flex cursor-pointer items-center gap-2 px-2 py-1.5 text-xs',
                      tappableRowClassName
                    )}
                  >
                    <OrphanEntryLine
                      entry={a}
                      names={orphans.names}
                      dim={!on}
                      lead={
                        <Checkbox
                          checked={on}
                          onChange={() => setExcluded((prev) => toggleInSet(prev, a.id))}
                          aria-label={t('miningTax.changePayee.include', { date: a.date })}
                        />
                      }
                    />
                  </label>
                </li>
              );
            })}
          </DividedList>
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
          {orphans && (
            <Button
              loading={pending}
              aria-disabled={count === 0 || undefined}
              onClick={() => void dismiss()}
            >
              {t('miningTax.changePayee.dismiss', { count })}
            </Button>
          )}
          <Button
            variant="primary"
            loading={pending}
            aria-disabled={!target || count === 0 || undefined}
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
