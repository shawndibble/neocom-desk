import { useId, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Field,
  FieldError,
  Fields,
  NativeSelect,
  TextInput,
  Tooltip,
} from '@/components/ui';
import type { SrpOpChoice } from '@/features/fleets/useSrpFleetOps';
import { cx } from '@/lib/cx';
import type { DoctrineCheckRecord } from '../srpTypes';
import { DoctrineCheckView } from './DoctrineCheckView';
import { NotCoveredNote } from './NotCoveredNote';

export interface FileFormErrors {
  link?: string;
  fleet?: string;
  form?: string;
  notCovered?: boolean;
}

interface MemberFileFormProps {
  link: string;
  onLink: (value: string) => void;
  fleet: string;
  onFleet: (value: string) => void;
  fleetRef: RefObject<HTMLInputElement | null>;
  fleetRequired: boolean;
  windowDays: number;
  errors: FileFormErrors;
  doctrine?: { check: DoctrineCheckRecord | undefined; checking: boolean };
  busy: boolean;
  onSubmit: () => void;
  fullWidth?: boolean;
  ops?: readonly SrpOpChoice[];
  opId?: string;
  onOp?: (id: string) => void;
}

export function MemberFileForm({
  link,
  onLink,
  fleet,
  onFleet,
  fleetRef,
  fleetRequired,
  windowDays,
  errors,
  doctrine,
  busy,
  onSubmit,
  fullWidth = false,
  ops = [],
  opId = '',
  onOp,
}: MemberFileFormProps) {
  const { t } = useTranslation();
  const linkId = useId();
  const fleetId = useId();
  const opFieldId = useId();
  const picked = ops.some((op) => op.id === opId);
  const linkErr = `${linkId}-err`;
  const fleetErr = `${fleetId}-err`;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <form className="space-y-3" onSubmit={submit} noValidate>
      <Fields variant="form">
        <Field
          label={t('srpMember.file.link')}
          htmlFor={linkId}
          note={
            errors.link ? (
              <FieldError id={linkErr}>{errors.link}</FieldError>
            ) : (
              t('srpMember.file.linkNote', { days: windowDays })
            )
          }
        >
          <TextInput
            id={linkId}
            value={link}
            onChange={(e) => onLink(e.target.value)}
            placeholder={t('srpMember.file.linkPlaceholder')}
            className="w-full max-w-xl"
            inputMode="url"
            autoComplete="off"
            aria-invalid={errors.link ? true : undefined}
            aria-describedby={errors.link ? linkErr : undefined}
          />
        </Field>
        {ops.length > 0 && (
          <Field
            label={t('fleets.integrations.srp.fleetOp')}
            htmlFor={opFieldId}
            note={t(
              picked
                ? 'fleets.integrations.srp.pickedNote'
                : 'fleets.integrations.srp.untrackedNote'
            )}
          >
            <NativeSelect id={opFieldId} value={opId} onChange={(e) => onOp?.(e.target.value)}>
              <option value="">{t('fleets.integrations.srp.untracked')}</option>
              {ops.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}
        {!picked && (
          <Field
            label={fleetRequired ? t('srpMember.file.fleet') : t('srpMember.file.fleetOptional')}
            htmlFor={fleetId}
            note={
              errors.fleet ? (
                <FieldError id={fleetErr}>{errors.fleet}</FieldError>
              ) : fleetRequired ? (
                t('srpMember.file.fleetNoteRequired')
              ) : undefined
            }
          >
            <TextInput
              id={fleetId}
              ref={fleetRef}
              value={fleet}
              onChange={(e) => onFleet(e.target.value)}
              placeholder={t('srpMember.file.fleetPlaceholder')}
              className="w-full max-w-xl"
              autoComplete="off"
              aria-required={fleetRequired || undefined}
              aria-invalid={errors.fleet ? true : undefined}
              aria-describedby={errors.fleet ? fleetErr : undefined}
            />
          </Field>
        )}
      </Fields>
      <div aria-live="polite">
        {doctrine?.checking ? (
          <p className="text-xs text-text-dim">{t('srpMember.file.doctrineChecking')}</p>
        ) : (
          <DoctrineCheckView check={doctrine?.check} audience="pilot" />
        )}
      </div>
      {errors.notCovered ? <NotCoveredNote /> : null}
      {errors.form ? (
        <p role="alert" className="text-sm text-danger">
          {errors.form}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Tooltip content={link.trim() === '' ? t('common.needsInput') : null}>
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            aria-disabled={link.trim() === '' || undefined}
            className={cx(fullWidth && 'min-h-9 w-full')}
          >
            {busy ? t('srpMember.file.filing') : t('srpMember.file.submit')}
          </Button>
        </Tooltip>
      </div>
    </form>
  );
}
