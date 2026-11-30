import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { rowInteractiveClassName } from '@/components/ui/controlStyles';
import { RowCaret } from '@/components/ui/RowCaret';
import { cx } from '@/lib/cx';
import { ROW_TARGET_CLASS } from '../rowTarget';
import type { RichLayout } from './richRows';
import type { LinkedRichRow } from './types';

export function RichRowFrame({
  row,
  layout,
  className,
  style,
  mark,
  text,
}: {
  row: LinkedRichRow & { label: string };
  layout: RichLayout;
  className: string;
  style: CSSProperties | undefined;
  mark: ReactNode;
  text: ReactNode;
}) {
  const linked = row.to !== undefined;
  return (
    <div
      data-row
      className={cx(
        'grid items-center gap-2 text-xs',
        style === undefined && className,
        linked && cx('group relative -mx-1 rounded-xs px-1', rowInteractiveClassName)
      )}
      style={style}
    >
      {row.to !== undefined ? (
        <Link to={row.to} className={cx(ROW_TARGET_CLASS, 'block text-text-dim')}>
          {row.label}
        </Link>
      ) : (
        <span className="truncate text-text-dim">{row.label}</span>
      )}
      <span aria-hidden="true" className="contents">
        {mark}
      </span>
      {text}
      {layout.cells.map((_, i) => (
        <span key={i} data-cell className="truncate text-end tabular-nums text-text-dim">
          {row.cells?.[i] ?? ''}
        </span>
      ))}
      {layout.linked && <span aria-hidden="true">{linked && <RowCaret />}</span>}
    </div>
  );
}
