import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { focusRingClassName, interactiveClassName } from './controlStyles';

export type ActionTileTone = 'primary' | 'neutral' | 'danger';

const TONE_CLASS: Record<ActionTileTone, string> = {
  primary:
    'bg-accent text-accent-contrast not-aria-disabled:hover:bg-accent/85 not-aria-disabled:active:bg-accent/70',
  neutral:
    'bg-panel-2 text-text not-aria-disabled:hover:bg-line-bright/40 not-aria-disabled:active:bg-panel-2',
  danger:
    'bg-danger/15 text-danger not-aria-disabled:hover:bg-danger/25 not-aria-disabled:active:bg-danger/20',
};

interface ActionTileProps {
  icon: ReactNode;
  label: string;
  name: string;
  tone?: ActionTileTone;
  pressed?: boolean;
  disabled?: boolean;
  describedBy?: string;
  onClick: () => void;
}

/** @summary A square action with an icon over a short visible label, four to a row (the Star Map's system panel). */
export function ActionTile({
  icon,
  label,
  name,
  tone = 'neutral',
  pressed,
  disabled = false,
  describedBy,
  onClick,
}: ActionTileProps) {
  return (
    <button
      type="button"
      aria-label={name}
      aria-pressed={pressed}
      aria-disabled={disabled || undefined}
      aria-describedby={describedBy}
      onClick={disabled ? undefined : onClick}
      className={cx(
        'flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xs px-1 py-2 text-center text-[0.6875rem] leading-tight font-semibold tracking-widest uppercase',
        interactiveClassName,
        focusRingClassName,
        TONE_CLASS[tone],
        disabled && 'opacity-50'
      )}
    >
      <span aria-hidden="true" className="text-base">
        {icon}
      </span>
      {label}
    </button>
  );
}
