import type { ReactNode } from 'react';
import { Radio } from '@/components/ui';
import { selectedRowClassName, tappableRowClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';

interface Props {
  checked: boolean;
  onSelect: () => void;
  title: string;
  hint: string;
  children?: ReactNode;
}

export function OutcomeChoice({ checked, onSelect, title, hint, children }: Props) {
  return (
    <div
      aria-current={checked ? 'true' : undefined}
      className={cx(
        'rounded-xs border border-line p-2.5',
        checked ? selectedRowClassName : 'border-l-2 border-l-transparent'
      )}
    >
      <label className={cx('flex cursor-pointer items-start gap-2', tappableRowClassName)}>
        <Radio name="resolve-outcome" checked={checked} onChange={onSelect} className="mt-0.5" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{title}</span>
          <span className="block text-xs text-text-dim">{hint}</span>
        </span>
      </label>
      {checked && <div className="mt-2 space-y-2 pl-6">{children}</div>}
    </div>
  );
}
