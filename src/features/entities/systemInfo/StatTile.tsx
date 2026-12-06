import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { Well } from '@/components/ui/Well';

export const NO_DATA = '—';

export function StatTile({
  label,
  value,
  sub,
  color,
  valueClassName,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  color?: string;
  valueClassName?: string;
}) {
  return (
    <Well size="md" className="min-w-0">
      <div className="text-[0.6875rem] text-text-dim">{label}</div>
      <div
        className={cx('text-xl font-semibold tabular-nums', valueClassName)}
        style={color ? { color } : undefined}
      >
        {value}
      </div>
      {sub !== undefined && <div className="truncate text-xs text-text-dim">{sub}</div>}
    </Well>
  );
}
