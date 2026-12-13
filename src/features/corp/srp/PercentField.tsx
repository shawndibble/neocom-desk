import { useTranslation } from 'react-i18next';
import { Field, FieldError, TextInput } from '@/components/ui';

export function PercentField({
  id,
  label,
  note,
  value,
  invalid,
  onChange,
}: {
  id: string;
  label: string;
  note: string;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const errId = `${id}-err`;
  return (
    <Field label={label} htmlFor={id} note={note}>
      <div className="flex items-center gap-2">
        <TextInput
          id={id}
          inputMode="decimal"
          className="w-24"
          value={value}
          placeholder={t('srp.settings.percentOff')}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? errId : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="text-text-dim">%</span>
      </div>
      {invalid && (
        <FieldError id={errId} className="w-full">
          {t('srp.settings.percentInvalid')}
        </FieldError>
      )}
    </Field>
  );
}
