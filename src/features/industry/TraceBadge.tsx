import type { ReactNode } from 'react';
import { toggleChipStateClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { badgeClassName } from './materialsTableStyle';

export function TraceBadge({
  pressed,
  label,
  onClick,
  children,
}: {
  pressed: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      className={cx(badgeClassName, toggleChipStateClassName(pressed))}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
