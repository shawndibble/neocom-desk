import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Fields, Modal, TextInput } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import type { PayeeRecord } from '@/db';
import { parseTaxPct } from '@/features/survey/moonTaxPayee';
import { changePayee, type PayeeChangeInput } from './ledgerActions';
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
  payments: PayeeChangeInput['payments'];
  onClose: () => void;
  onRecreated: (payee: PayeeRecord) => void;
}

export function RecreatePayeeDialog({
  target,
  payments,
  onClose,
  onRecreated,
}: RecreatePayeeDialogProps) {
  const { t } = useTranslation();
  const id = useId();
  const { group, entityId, name, kind } = target;
  const [pct, setPct] = useState(group.taxPct === null ? '' : String(group.taxPct));
  const { pending, error, run } = useLedgerAction();
  const rate = parseTaxPct(pct);

  async function confirm() {
    if (rate === null) return;
    let payee: PayeeRecord | undefined;
    const result = await run(async () => {
      ({ payee } = await createPayeeOnce(
        ownerOf(group),
        { name, defaultTaxPct: rate, entityId, entityKind: kind ?? null },
        (payees) => payees.find((p) => p.entityId === entityId)
      ));
      return changePayee(payee, {
        assignments: group.assignments,
        onlyDeletedPayees: true,
        payments,
      });
    });
    if (!result.ok || !payee) return;
    onRecreated(payee);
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
        {rate === null && (
          <p id={`${id}-reason`} className="text-xs text-text-dim">
            {t('miningTax.orphaned.rateNeeded')}
          </p>
        )}
        <LedgerActionError error={error} />
        <DialogFooter>
          <Button onClick={onClose}>{t('filters.cancel')}</Button>
          <Button
            variant="primary"
            loading={pending}
            aria-disabled={rate === null || undefined}
            aria-describedby={rate === null ? `${id}-reason` : undefined}
            onClick={() => void confirm()}
          >
            {t('miningTax.orphaned.recreateConfirm')}
          </Button>
        </DialogFooter>
      </div>
    </Modal>
  );
}
