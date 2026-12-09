import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '@/lib/cx';
import * as Icon from './icons';
import { SWATCHES, SWATCH_BG_CLASS, type Swatch } from './swatches';

export interface SwatchPickerProps {
  label: string;
  value: Swatch | null;
  onChange: (value: Swatch | null) => void;
  className?: string;
}

const CHIP =
  'flex size-6 touch:size-8 cursor-pointer items-center justify-center rounded-full border border-line-bright peer-checked:ring-2 peer-checked:ring-text peer-checked:ring-offset-1 peer-checked:ring-offset-panel peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent';

export function SwatchPicker({ label, value, onChange, className }: SwatchPickerProps) {
  const { t } = useTranslation();
  const name = useId();
  const options: readonly (Swatch | null)[] = [null, ...SWATCHES];
  return (
    <div role="radiogroup" aria-label={label} className={cx('flex flex-wrap gap-2', className)}>
      {options.map((option) => {
        const optionLabel = t(`swatch.${option ?? 'none'}`);
        return (
          <label key={option ?? 'none'} className="relative" title={optionLabel}>
            <input
              type="radio"
              name={name}
              aria-label={optionLabel}
              checked={value === option}
              onChange={() => onChange(option)}
              className="peer sr-only"
            />
            <span className={cx(CHIP, option !== null && SWATCH_BG_CLASS[option])}>
              {option === null && (
                <Icon.Close aria-hidden="true" size={Icon.ICON_SIZE.sm} className="text-text-dim" />
              )}
            </span>
          </label>
        );
      })}
    </div>
  );
}
