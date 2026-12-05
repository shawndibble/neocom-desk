import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Fields, Modal, TextInput, Tooltip } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import type { PayeeRecord } from '@/db';
import { changePayee, type PayeeChangeReceipt } from './ledgerActions';
import { LedgerActionError } from './LedgerActionError';
import { ownerOf, type OrphanGroup } from './orphanedPayees';
import { createPayeeOnce, type PayeeEntityKind } from './payees';
import { useLedgerAction } from './useLedgerAction';

export interface RecreateTarget {
  group: OrphanGroup;
  entityId: number;
  name: string;
  kind: PayeeEntityKind | undefined;
}

interface RecreatePayeeDialogProps {
  target: RecreateTarget;
  onClose: () => void;
  onRecreated: (receipt: PayeeChangeReceipt, payee: PayeeRecord) => void;
}

export function RecreatePayeeDialog({ target, onClose, onRecreated }: RecreatePayeeDialogProps) {
  const { t } = useTranslation();
  const id = useId();
  const { group, entityId, name, kind } = target;
  const [pct, setPct] = useState(group.taxPct === null ? '' : String(group.taxPct));
  const { pending, error, run } = useLedgerAction();
  const rate = Number(pct);
  const valid = pct.trim() !== '' && Number.isFinite(rate) && rate >= 0 && rate <= 100;

  async function confirm() {
    if (!valid) return;
    let payee: PayeeRecord | undefined;
    const result = await run(async () => {
      ({ payee } = await createPayeeOnce(
        ownerOf(group),
        { name, defaultTaxPct: rate, entityId, entityKind: kind ?? null },
        (payees) => payees.find((p) => p.entityId === entityId)
      ));
      return changePayee(payee, { assignments: group.assignments });
    });
    if (!result.ok || !payee) return;
    onRecreated(result.value, payee);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      dismissOnOutsidePress={false}
      title={t('miningTax.orphaned.recreateTitle', { name })}
    >
      <div className="space-y-3 text-sm">
        <p className="text-xs text-text-dim">
          {t('miningTax.orphaned.recreateBody', { name, count: group.assignments.length })}
        </p>
        <Fields>
          <Field
            label={t('miningTax.orphaned.recreateRateLabel')}
            htmlFor={`${id}-pct`}
            {...(group.taxPct === null ? { note: t('miningTax.orphaned.recreateRateHint') } : {})}
          >
            <TextInput
              id={`${id}-pct`}
              className="w-24"
              type="number"
              min={0}
              max={100}
              step="0.1"
              value={pct}
              onChange={(e) => setPct(e.target.value)}
            />
          </Field>
        </Fields>
        <LedgerActionError error={error} />
        <DialogFooter>
          <Button onClick={onClose}>{t('filters.cancel')}</Button>
          <Tooltip content={valid ? null : t('miningTax.payeeTaxPctInvalid')}>
            <Button
              variant="primary"
              loading={pending}
              aria-disabled={!valid || undefined}
              onClick={() => void confirm()}
            >
              {t('miningTax.orphaned.recreateConfirm')}
            </Button>
          </Tooltip>
        </DialogFooter>
      </div>
    </Modal>
  );
}
