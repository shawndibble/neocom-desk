import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Modal,
  plainTextActionClassName,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tooltip,
} from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { Well } from '@/components/ui/Well';
import type { MiningTaxAssignmentRecord, PayeeRecord } from '@/db';
import { toggleInSet } from '@/lib/sets';
import { IncludeList } from './IncludeList';
import {
  changePayee,
  type LedgerActionResult,
  type PayeeChangeInput,
  type PayeeChangeReceipt,
} from './ledgerActions';
import { LedgerActionError } from './LedgerActionError';
import { OrphanEntryLine, type OrphanEntryNames } from './OrphanEntryList';
import { byDate } from './orphanedPayees';
import { useLedgerAction } from './useLedgerAction';

interface OrphanAssignDialogProps {
  entries: readonly MiningTaxAssignmentRecord[];
  names: OrphanEntryNames;
  payees: readonly PayeeRecord[];
  payments: PayeeChangeInput['payments'];
  onClose: () => void;
  onChanged: (receipt: PayeeChangeReceipt, payee: PayeeRecord, count: number) => void;
  onDismiss: (
    entries: readonly MiningTaxAssignmentRecord[]
  ) => Promise<LedgerActionResult<unknown>>;
}

const unitOf = (a: MiningTaxAssignmentRecord) => a.groupId ?? a.id;

export function OrphanAssignDialog({
  entries,
  names,
  payees,
  payments,
  onClose,
  onChanged,
  onDismiss,
}: OrphanAssignDialogProps) {
  const { t } = useTranslation();
  const reasonId = useId();
  const [payeeId, setPayeeId] = useState('');
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [confirmingDismiss, setConfirmingDismiss] = useState(false);
  const { pending, error, run } = useLedgerAction();
  const target = payees.find((p) => p.id === payeeId);
  const sorted = useMemo(() => byDate(entries), [entries]);
  const included = sorted.filter((a) => !excluded.has(unitOf(a)));
  const count = included.length;
  const blockedReason =
    count === 0
      ? t('common.nothingSelected')
      : target
        ? null
        : t('miningTax.changePayee.needsPayee');

  async function confirm() {
    if (!target || count === 0) return;
    const result = await run(() =>
      changePayee(target, { assignments: included, onlyDeletedPayees: true, payments })
    );
    if (!result.ok) return;
    onChanged(result.value, target, count);
    onClose();
  }

  async function dismiss() {
    if (count === 0) return;
    await run(() => onDismiss(included), onClose);
  }

  return (
    <Modal
      open
      onClose={onClose}
      dismissOnOutsidePress={false}
      title={t('miningTax.changePayee.orphanTitle')}
    >
      <div className="space-y-3 text-sm">
        <p className="text-xs text-text-dim">{t('miningTax.changePayee.orphanBody')}</p>
        <IncludeList
          className="max-h-60 overflow-y-auto"
          items={sorted.map((a) => ({
            key: a.id,
            date: a.date,
            on: !excluded.has(unitOf(a)),
            content: <OrphanEntryLine entry={a} names={names} />,
          }))}
          onToggle={(id) => {
            const entry = sorted.find((a) => a.id === id);
            if (entry) setExcluded((prev) => toggleInSet(prev, unitOf(entry)));
          }}
        />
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
        {confirmingDismiss && (
          <Well
            role="group"
            aria-label={t('miningTax.changePayee.dismissTitle')}
            className="space-y-2 text-xs"
          >
            <p>{t('miningTax.changePayee.dismissEffect', { count })}</p>
            <div className="flex flex-wrap gap-2">
              <Tooltip content={count === 0 ? t('common.nothingSelected') : null}>
                <Button
                  size="sm"
                  variant="danger"
                  loading={pending}
                  aria-disabled={count === 0 || undefined}
                  onClick={() => void dismiss()}
                >
                  {t('miningTax.changePayee.dismiss', { count })}
                </Button>
              </Tooltip>
              <Button
                size="sm"
                aria-disabled={pending || undefined}
                onClick={() => setConfirmingDismiss(false)}
              >
                {t('common.cancel')}
              </Button>
            </div>
          </Well>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {!confirmingDismiss && (
            <button
              type="button"
              className={plainTextActionClassName()}
              aria-disabled={pending || undefined}
              onClick={() => {
                if (!pending) setConfirmingDismiss(true);
              }}
            >
              {t('miningTax.changePayee.dismissAction')}
            </button>
          )}
          <DialogFooter className="ml-auto">
            <Button onClick={onClose}>{t('filters.cancel')}</Button>
            <Button
              variant="primary"
              loading={pending}
              aria-disabled={blockedReason !== null || undefined}
              aria-describedby={blockedReason ? reasonId : undefined}
              onClick={() => void confirm()}
            >
              {t('miningTax.changePayee.confirm')}
            </Button>
          </DialogFooter>
        </div>
        {blockedReason && (
          <p id={reasonId} className="text-xs text-text-dim">
            {blockedReason}
          </p>
        )}
      </div>
    </Modal>
  );
}
