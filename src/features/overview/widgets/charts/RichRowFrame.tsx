import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { rowInteractiveClassName } from '@/components/ui/controlStyles';
import { RowCaret } from '@/components/ui/RowCaret';
import { cx } from '@/lib/cx';
import { ROW_TARGET_CLASS } from '../rowTarget';
import { MarkTip } from './MarkTip';
import { useMarkTip } from './useMarkTip';
import type { RichLayout } from './richRows';
import type { ChartTip, LinkedRichRow } from './types';

export function RichRowFrame({
  row,
  layout,
  style,
  mark,
  text,
  tip,
}: {
  row: LinkedRichRow & { key: string; label: string };
  layout: RichLayout;
  style: CSSProperties;
  mark: ReactNode;
  text: ReactNode;
  tip?: ChartTip;
}) {
  const linked = row.to !== undefined;
  const { active, bind, close } = useMarkTip();
  return (
    <div
      {...(tip && bind(row.key))}
      data-row={row.key}
      className={cx(
        'relative grid items-center gap-2 text-xs',
        linked && cx('group -mx-1 rounded-xs px-1', rowInteractiveClassName)
      )}
      style={style}
    >
      {row.to !== undefined ? (
        <Link to={row.to} className={cx(ROW_TARGET_CLASS, 'block truncate text-text-dim')}>
          {row.label}
        </Link>
      ) : (
        <span aria-hidden="true" className="truncate text-text-dim">
          {row.label}
        </span>
      )}
      <span aria-hidden="true" className="contents">
        {mark}
        {text}
        {layout.cells.map((_, i) => (
          <span key={i} data-cell className="truncate text-end tabular-nums text-text-dim">
            {row.cells?.[i] ?? ''}
          </span>
        ))}
        {layout.linked && <span>{linked && <RowCaret />}</span>}
      </span>
      {tip && active === row.key && <MarkTip tip={tip} onClose={close} />}
    </div>
  );
}
