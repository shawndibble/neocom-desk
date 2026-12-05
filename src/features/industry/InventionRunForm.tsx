import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldError, SegmentedControl, ValueList, ValueRow } from '@/components/ui';
import { Field, Fields } from '@/components/ui/Fields';
import type { InventionCopiesWent } from '@/db';
import { formatIsk } from '@/lib/isk';
import { unmaskNumber } from '@/lib/numberMask';
import { SourcingInput } from './SourcingInput';
import { validateInventionRunInput, type InventionRunInput } from './inventionRunLog';

const WENT_OPTIONS: InventionCopiesWent[] = ['used', 'kept', 'sold'];

function NumberField({
  label,
  value,
  invalid,
  errorId,
  onCommit,
}: {
  label: string;
  value: number | undefined;
  invalid?: boolean;
  errorId?: string;
  onCommit: (value: number) => void;
}) {
  return (
    <Fields variant="stacked">
      <Field label={label}>
        <SourcingInput
          value={value}
          label={label}
          inputMode="numeric"
          widthClassName="w-full"
          invalid={invalid}
          describedBy={invalid ? errorId : undefined}
          parse={(raw) => unmaskNumber(raw)}
          onCommit={(next) => onCommit(next ?? 0)}
        />
      </Field>
    </Fields>
  );
}

export function InventionRunForm({
  formId,
  value,
  onChange,
  onSubmit,
  children,
}: {
  formId: string;
  value: InventionRunInput;
  onChange: (next: InventionRunInput) => void;
  onSubmit: (input: InventionRunInput) => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const [attempted, setAttempted] = useState(false);
  const errorId = useId();
  const errors = attempted ? validateInventionRunInput(value) : {};
  const spent = value.materialCost + value.jobFee;
  const set = (patch: Partial<InventionRunInput>) => onChange({ ...value, ...patch });
  const errorText = [
    errors.attempts && t('industry.inventionRuns.attemptsError'),
    errors.succeeded && t('industry.inventionRuns.succeededError'),
    errors.runsPerCopy && t('industry.inventionRuns.runsPerCopyError'),
    errors.cost && t('industry.productionRunCostError'),
    errors.sold && t('industry.inventionRuns.soldError'),
  ].filter(Boolean);

  return (
    <form
      id={formId}
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setAttempted(true);
        if (Object.keys(validateInventionRunInput(value)).length > 0) return;
        onSubmit(value);
      }}
    >
      {children}
      <div className="grid grid-cols-3 gap-3">
        <NumberField
          label={t('industry.inventionRuns.attempts')}
          value={value.attempts}
          invalid={errors.attempts}
          errorId={errorId}
          onCommit={(attempts) => set({ attempts })}
        />
        <NumberField
          label={t('industry.inventionRuns.succeeded')}
          value={value.succeeded}
          invalid={errors.succeeded}
          errorId={errorId}
          onCommit={(succeeded) => set({ succeeded })}
        />
        <NumberField
          label={t('industry.inventionRuns.runsPerCopy')}
          value={value.runsPerCopy}
          invalid={errors.runsPerCopy}
          errorId={errorId}
          onCommit={(runsPerCopy) => set({ runsPerCopy })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <NumberField
          label={t('industry.inventionRuns.materialCost')}
          value={value.materialCost}
          invalid={errors.cost}
          errorId={errorId}
          onCommit={(materialCost) => set({ materialCost })}
        />
        <NumberField
          label={t('industry.inventionRuns.jobFee')}
          value={value.jobFee}
          invalid={errors.cost}
          errorId={errorId}
          onCommit={(jobFee) => set({ jobFee })}
        />
      </div>
      <ValueList variant="plain">
        <ValueRow
          label={t('industry.inventionRuns.spent')}
          value={<span className="tabular-nums">{formatIsk(spent)}</span>}
        />
        <ValueRow
          label={t('industry.inventionRuns.perCopy')}
          value={
            <span className="tabular-nums">
              {value.succeeded > 0 ? formatIsk(spent / value.succeeded) : '—'}
            </span>
          }
        />
      </ValueList>
      <div className="space-y-2">
        <p className="text-xs text-text-dim">
          {t('industry.inventionRuns.copies', { count: value.succeeded })}
        </p>
        <SegmentedControl
          label={t('industry.inventionRuns.wentLabel')}
          size="sm"
          uppercase={false}
          options={WENT_OPTIONS.map((went) => ({
            value: went,
            label: t(`industry.inventionRuns.went.${went}`),
          }))}
          value={value.went ?? ''}
          onChange={(went) => set({ went: went as InventionCopiesWent })}
        />
        {value.went === 'sold' && (
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label={t('industry.inventionRuns.soldCount')}
              value={value.soldCount}
              invalid={errors.sold}
              errorId={errorId}
              onCommit={(soldCount) => set({ soldCount })}
            />
            <NumberField
              label={t('industry.inventionRuns.soldPrice')}
              value={value.soldPrice}
              onCommit={(soldPrice) => set({ soldPrice })}
            />
          </div>
        )}
      </div>
      {errorText.length > 0 && <FieldError id={errorId}>{errorText.join(' ')}</FieldError>}
    </form>
  );
}

export function InventionRunEditForm({
  formId,
  initial,
  onSubmit,
  onDirtyChange,
}: {
  formId: string;
  initial: InventionRunInput;
  onSubmit: (input: InventionRunInput) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <InventionRunForm
      formId={formId}
      value={value}
      onChange={(next) => {
        setValue(next);
        onDirtyChange(JSON.stringify(next) !== JSON.stringify(initial));
      }}
      onSubmit={onSubmit}
    />
  );
}
