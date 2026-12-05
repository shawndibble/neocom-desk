import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { db, type ProductionRunRecord } from '@/db';
import { removeProductionOrderWatch, removeProductionSaleLink, scheduleSync } from '@/sync';
import { Button, FieldError, IconButton, Modal } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import { Field, Fields } from '@/components/ui/Fields';
import * as Icon from '@/components/ui/icons';
import { SourcingInput } from './SourcingInput';
import type { ProductionRunSummary } from './productionRunSummary';
import { validateProductionRunInput, type ProductionRunInput } from './productionRunInput';
import { inventionRunFields, inventionRunInput, type InventionRunInput } from './inventionRunLog';
import { InventionRunEditForm } from './InventionRunForm';
import { formatIsk } from '@/lib/isk';
import { unmaskNumber } from '@/lib/numberMask';

interface RunForm {
  quantity: string;
  materialCost: string;
  jobFee: string;
}

const EMPTY_FORM: RunForm = { quantity: '', materialCost: '', jobFee: '' };

function runForm(run: Pick<ProductionRunRecord, 'quantity' | 'materialCost' | 'jobFee'>): RunForm {
  return {
    quantity: String(run.quantity),
    materialCost: String(Math.round(run.materialCost)),
    jobFee: String(Math.round(run.jobFee)),
  };
}

export function ProductionRunEditModal({
  characterId,
  row,
  onClose,
  onDelete,
}: {
  characterId: number;
  row: Pick<ProductionRunSummary, 'run' | 'saleLinks' | 'orderWatches'> | undefined;
  onClose: () => void;
  onDelete: (runId: string) => void;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const [dirty, setDirty] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const invention = row?.run.invention;

  async function saveRun(patch: Partial<ProductionRunRecord>) {
    if (!row) return;
    setSaveFailed(false);
    try {
      await db.productionRuns.put({ ...row.run, ...patch, updatedAt: Date.now() });
    } catch {
      setSaveFailed(true);
      return;
    }
    scheduleSync(characterId, { collections: ['productionRuns'] });
    setDirty(false);
    onClose();
  }

  function saveEdit({ quantity, materialCost, jobFee }: ProductionRunInput) {
    return saveRun({ quantity, materialCost, jobFee, totalCost: materialCost + jobFee });
  }

  function saveInventionEdit(input: InventionRunInput) {
    if (!invention) return;
    return saveRun(inventionRunFields(input, invention));
  }

  return (
    <Modal
      open={row !== undefined}
      onClose={onClose}
      title={invention ? t('industry.inventionRuns.editTitle') : t('industry.editProductionRun')}
      dirty={dirty}
      footer={
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            {invention ? t('industry.inventionRuns.save') : t('industry.saveProductionRun')}
          </Button>
        </DialogFooter>
      }
    >
      {row && (
        <div className="space-y-4">
          {invention ? (
            <InventionRunEditForm
              key={row.run.id}
              formId={formId}
              initial={inventionRunInput({ ...row.run, invention })}
              onSubmit={(input) => void saveInventionEdit(input)}
              onDirtyChange={setDirty}
            />
          ) : (
            <ProductionRunForm
              key={row.run.id}
              formId={formId}
              initial={row.run}
              onSubmit={(input) => void saveEdit(input)}
              onDirtyChange={setDirty}
            />
          )}
          {saveFailed && <InlineError>{t('industry.productionRunSaveError')}</InlineError>}
          {(row.saleLinks.length > 0 || row.orderWatches.length > 0) && (
            <div className="space-y-1 border-t border-line pt-3">
              <p className={eyebrowClassName}>{t('industry.linkedSales')}</p>
              <ul className="space-y-1">
                {row.saleLinks.map((link) => (
                  <li
                    key={link.id}
                    className="flex items-center justify-between gap-2 text-[0.6875rem]"
                  >
                    <span>
                      {t('industry.linkedSaleRow', {
                        quantity: link.quantity,
                        price: formatIsk(link.unitPrice),
                      })}
                      {link.transactionId === undefined && ` (${t('industry.manualSale')})`}
                    </span>
                    <IconButton
                      size="sm"
                      variant="plain"
                      icon={<Icon.Close />}
                      label={t('industry.unlinkSale')}
                      onClick={() => void removeProductionSaleLink(characterId, link.id)}
                    />
                  </li>
                ))}
                {row.orderWatches.map((watch) => (
                  <li
                    key={watch.id}
                    className="flex items-center justify-between gap-2 text-[0.6875rem]"
                  >
                    <span>
                      {t('industry.watchedOrderRow', {
                        filled: watch.filled,
                        total: watch.initialVolumeRemain,
                        price: formatIsk(watch.unitPrice),
                        status: watch.closed
                          ? t('industry.watchedOrderClosed')
                          : t('industry.watchedOrderOpen'),
                      })}
                    </span>
                    <IconButton
                      size="sm"
                      variant="plain"
                      icon={<Icon.Close />}
                      label={t('industry.unwatchOrder')}
                      onClick={() => void removeProductionOrderWatch(characterId, watch.id)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Button variant="danger" onClick={() => onDelete(row.run.id)}>
            <Icon.Close />{' '}
            {invention ? t('industry.inventionRuns.delete') : t('industry.deleteProductionRun')}
          </Button>
        </div>
      )}
    </Modal>
  );
}

interface ProductionRunFormProps {
  hint?: string;
  formId?: string;
  onDirtyChange?: (dirty: boolean) => void;
  initial: Pick<ProductionRunRecord, 'quantity' | 'materialCost' | 'jobFee'> | null;
  onSubmit: (input: ProductionRunInput) => void;
  submitLabel?: string;
}

export function ProductionRunForm({
  hint,
  formId,
  onDirtyChange,
  initial,
  onSubmit,
  submitLabel,
}: ProductionRunFormProps) {
  const [form, onChange] = useState<RunForm>(() => (initial ? runForm(initial) : EMPTY_FORM));
  const { t } = useTranslation();
  const [attempted, setAttempted] = useState(false);
  const quantityErrorId = useId();
  const costErrorId = useId();
  const input: ProductionRunInput = {
    quantity: unmaskNumber(form.quantity) ?? 0,
    materialCost: unmaskNumber(form.materialCost) ?? 0,
    jobFee: unmaskNumber(form.jobFee) ?? 0,
  };
  const { materialCost, jobFee } = input;
  const dirty = initial !== null && JSON.stringify(form) !== JSON.stringify(runForm(initial));
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  const errors = attempted ? validateProductionRunInput(input) : {};

  function submit() {
    setAttempted(true);
    const found = validateProductionRunInput(input);
    if (found.quantity || found.cost) return;
    onSubmit(input);
  }

  return (
    <form
      id={formId}
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {hint && <p className="text-[0.6875rem] text-text-dim">{hint}</p>}
      <div className="grid grid-cols-3 gap-3">
        <Fields variant="stacked">
          <Field label={t('industry.quantity')}>
            <SourcingInput
              value={unmaskNumber(form.quantity)}
              label={t('industry.quantity')}
              inputMode="numeric"
              widthClassName="w-full"
              invalid={errors.quantity}
              describedBy={errors.quantity ? quantityErrorId : undefined}
              parse={(raw) => unmaskNumber(raw)}
              onCommit={(value) =>
                onChange({ ...form, quantity: value === undefined ? '' : String(value) })
              }
            />
            {errors.quantity && (
              <FieldError id={quantityErrorId}>
                {t('industry.productionRunQuantityError')}
              </FieldError>
            )}
          </Field>
        </Fields>
        <Fields variant="stacked">
          <Field label={t('industry.materialCost')}>
            <SourcingInput
              value={unmaskNumber(form.materialCost)}
              label={t('industry.materialCost')}
              inputMode="numeric"
              widthClassName="w-full"
              invalid={errors.cost}
              describedBy={errors.cost ? costErrorId : undefined}
              parse={(raw) => unmaskNumber(raw)}
              onCommit={(value) =>
                onChange({ ...form, materialCost: value === undefined ? '' : String(value) })
              }
            />
          </Field>
        </Fields>
        <Fields variant="stacked">
          <Field label={t('industry.jobFee')}>
            <SourcingInput
              value={unmaskNumber(form.jobFee)}
              label={t('industry.jobFee')}
              inputMode="numeric"
              widthClassName="w-full"
              invalid={errors.cost}
              describedBy={errors.cost ? costErrorId : undefined}
              parse={(raw) => unmaskNumber(raw)}
              onCommit={(value) =>
                onChange({ ...form, jobFee: value === undefined ? '' : String(value) })
              }
            />
          </Field>
        </Fields>
      </div>
      {errors.cost && (
        <FieldError id={costErrorId}>{t('industry.productionRunCostError')}</FieldError>
      )}
      <div className="flex items-center justify-between gap-2 rounded-xs border border-line px-2.5 py-1.5 text-[0.6875rem]">
        <span className="font-semibold tracking-widest text-text-dim uppercase">
          {t('industry.totalCost')}
        </span>
        <span className="font-medium tabular-nums text-text">
          {formatIsk(materialCost + jobFee)}
        </span>
      </div>
      {submitLabel && (
        <Button variant="primary" onClick={submit} className="w-full justify-center">
          {submitLabel}
        </Button>
      )}
    </form>
  );
}
